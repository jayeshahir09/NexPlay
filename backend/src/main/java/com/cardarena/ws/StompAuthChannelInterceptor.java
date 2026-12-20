package com.cardarena.ws;

import com.cardarena.auth.AuthenticatedUser;
import com.cardarena.auth.JwtService;
import com.cardarena.rooms.RoomService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Enforces JWT authentication on STOMP CONNECT frames and room-membership authorization
 * on SUBSCRIBE frames so unauthorized clients cannot eavesdrop on room topics or game queues.
 */
@Component
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    private static final Logger log = LoggerFactory.getLogger(StompAuthChannelInterceptor.class);
    private static final Pattern ROOM_TOPIC_PATTERN = Pattern.compile("^/topic/rooms/([A-Za-z0-9]+)(?:/(?:chat|voice))?$");

    private final JwtService jwtService;
    private final RoomService roomService;

    public StompAuthChannelInterceptor(JwtService jwtService, @Lazy RoomService roomService) {
        this.jwtService = jwtService;
        this.roomService = roomService;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        if (StompCommand.CONNECT.equals(accessor.getCommand())) {
            String rawHeader = firstNativeHeader(accessor, "Authorization");
            if (rawHeader == null) {
                rawHeader = firstNativeHeader(accessor, "authorization");
            }
            if (rawHeader == null || !rawHeader.startsWith("Bearer ")) {
                throw new MessagingException("Missing Bearer token on WebSocket CONNECT.");
            }
            String token = rawHeader.substring(7).trim();
            JwtService.ParsedToken parsed = jwtService.parseAccessToken(token)
                    .orElseThrow(() -> new MessagingException("Invalid or expired WebSocket JWT."));
            accessor.setUser(new AuthenticatedUser(parsed.userId(), parsed.username(), parsed.role()));
            log.debug("WebSocket CONNECT authenticated user={}", parsed.username());
        } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            Principal principal = accessor.getUser();
            if (principal == null) {
                throw new MessagingException("Unauthenticated WebSocket SUBSCRIBE rejected.");
            }
            String destination = accessor.getDestination();
            if (destination != null) {
                Matcher matcher = ROOM_TOPIC_PATTERN.matcher(destination);
                if (matcher.matches()) {
                    String roomCode = matcher.group(1);
                    if (!roomService.isMember(roomCode, principal.getName())) {
                        log.warn("Blocked unauthorized WS subscribe user={} dest={}", principal.getName(), destination);
                        throw new MessagingException("Not authorized to subscribe to room " + roomCode);
                    }
                }
            }
        }
        return message;
    }

    private String firstNativeHeader(StompHeaderAccessor accessor, String name) {
        List<String> values = accessor.getNativeHeader(name);
        return (values == null || values.isEmpty()) ? null : values.getFirst();
    }
}
