package com.cardarena.ws;

import com.cardarena.auth.AuthenticatedUser;
import com.cardarena.common.api.ApiException;
import com.cardarena.games.common.GameActionRequest;
import com.cardarena.rooms.RoomDtos;
import com.cardarena.rooms.RoomEventPublisher;
import com.cardarena.rooms.RoomService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

@Controller
public class RoomWsController {

    private static final Logger log = LoggerFactory.getLogger(RoomWsController.class);
    private static final int MAX_ACTIONS_PER_SECOND = 15;
    private static final int MAX_CHAT_PER_3S = 5;

    private final RoomService roomService;
    private final RoomEventPublisher eventPublisher;
    private final SimpMessagingTemplate messagingTemplate;
    private final ConcurrentHashMap<String, Deque<Long>> rateBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Deque<Long>> chatRateBuckets = new ConcurrentHashMap<>();

    public RoomWsController(
            RoomService roomService,
            RoomEventPublisher eventPublisher,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.roomService = roomService;
        this.eventPublisher = eventPublisher;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("/rooms/{code}/action")
    public void handleAction(
            @DestinationVariable String code,
            @Payload GameActionRequest action,
            Principal principal
    ) {
        if (!(principal instanceof AuthenticatedUser user)) {
            return;
        }
        if (!allowAction(user.username())) {
            eventPublisher.sendUserError(user.username(), "RATE_LIMITED", "Too many game actions. Slow down.");
            return;
        }
        try {
            roomService.applyAction(code, user.id(), action);
        } catch (ApiException ex) {
            eventPublisher.sendUserError(user.username(), ex.getCode(), ex.getMessage());
        } catch (Exception ex) {
            log.error("Unexpected WebSocket game action error room={} user={}", code, user.username(), ex);
            eventPublisher.sendUserError(user.username(), "INTERNAL_ERROR", "Unable to process game action.");
        }
    }

    @MessageMapping("/rooms/{code}/chat")
    public void handleChat(
            @DestinationVariable String code,
            @Payload RoomDtos.ChatSendRequest request,
            Principal principal
    ) {
        if (!(principal instanceof AuthenticatedUser user)) {
            return;
        }
        if (!allowRate(chatRateBuckets, user.username(), MAX_CHAT_PER_3S, 3000L)) {
            eventPublisher.sendUserError(user.username(), "CHAT_RATE_LIMITED", "Sending messages too fast.");
            return;
        }
        try {
            String normalized = code.trim().toUpperCase(Locale.ROOT);
            RoomDtos.ChatMessage msg = roomService.postChatMessage(normalized, user.id(), request != null ? request.text() : null);
            messagingTemplate.convertAndSend("/topic/rooms/" + normalized + "/chat", msg);
        } catch (ApiException ex) {
            eventPublisher.sendUserError(user.username(), ex.getCode(), ex.getMessage());
        } catch (Exception ex) {
            log.warn("Chat send failed room={} user={}", code, user.username(), ex);
        }
    }

    /**
     * Relays WebRTC audio signaling frames strictly between seated members of the room.
     * Audio flows peer-to-peer over encrypted WebRTC DTLS-SRTP (zero server bandwidth cost).
     */
    @MessageMapping("/rooms/{code}/voice")
    public void handleVoiceSignal(
            @DestinationVariable String code,
            @Payload RoomDtos.VoiceSignal signal,
            Principal principal
    ) {
        if (!(principal instanceof AuthenticatedUser user) || signal == null || signal.type() == null) {
            return;
        }
        String normalized = code.trim().toUpperCase(Locale.ROOT);
        if (!roomService.isMember(normalized, user.username())) {
            return;
        }
        RoomDtos.VoiceSignal stamped = new RoomDtos.VoiceSignal(
                signal.type(),
                user.username(),
                signal.toUsername(),
                signal.muted(),
                signal.payload()
        );
        // Targeted signaling (OFFER / ANSWER / ICE_CANDIDATE) goes only to the intended peer
        if (signal.toUsername() != null && !signal.toUsername().isBlank()) {
            if (roomService.isMember(normalized, signal.toUsername())) {
                messagingTemplate.convertAndSendToUser(
                        signal.toUsername(),
                        "/queue/rooms/" + normalized + "/voice",
                        stamped
                );
            }
            return;
        }
        // Presence events (VOICE_JOIN / VOICE_LEAVE / VOICE_MUTE) broadcast to the room
        messagingTemplate.convertAndSend("/topic/rooms/" + normalized + "/voice", stamped);
    }

    private boolean allowAction(String username) {
        return allowRate(rateBuckets, username, MAX_ACTIONS_PER_SECOND, 1000L);
    }

    private boolean allowRate(ConcurrentHashMap<String, Deque<Long>> map, String key, int max, long windowMs) {
        long now = Instant.now().toEpochMilli();
        Deque<Long> hits = map.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (hits) {
            while (!hits.isEmpty() && now - hits.peekFirst() > windowMs) {
                hits.pollFirst();
            }
            if (hits.size() >= max) {
                return false;
            }
            hits.addLast(now);
            return true;
        }
    }
}
