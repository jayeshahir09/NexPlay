package com.cardarena.ws;

import com.cardarena.games.common.PlayerGameView;
import com.cardarena.rooms.GameRoom;
import com.cardarena.rooms.RoomEventPublisher;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;

@Component
public class StompRoomEventPublisher implements RoomEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(StompRoomEventPublisher.class);

    private final SimpMessagingTemplate messagingTemplate;

    public StompRoomEventPublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void publishLobbyUpdate(GameRoom room) {
        Map<String, Object> payload = Map.of(
                "type", "LOBBY_UPDATE",
                "code", room.getCode(),
                "gameType", room.getGameType().name(),
                "variant", room.getVariant().name(),
                "status", room.getStatus().name(),
                "maxPlayers", room.getMaxPlayers(),
                "hostUserId", room.getHostUserId() != null ? room.getHostUserId().toString() : "",
                "seats", room.toSeatViews(),
                "timestamp", Instant.now().toString()
        );
        messagingTemplate.convertAndSend("/topic/rooms/" + room.getCode(), payload);
    }

    @Override
    public void publishGameState(GameRoom room) {
        if (room.getEngine() == null) {
            return;
        }
        for (int i = 0; i < room.getMaxPlayers(); i++) {
            GameRoom.RoomSeat seat = room.getSeat(i);
            if (seat == null || seat.isBot()) {
                continue;
            }
            PlayerGameView privateView = room.getEngine().viewForSeat(i)
                    .withTurnDeadline(room.getTurnDeadlineEpochMs(), 15);
            try {
                // Sent strictly to the individual authenticated user queue — never leaks other hands
                messagingTemplate.convertAndSendToUser(
                        seat.getUsername(),
                        "/queue/rooms/" + room.getCode(),
                        privateView
                );
            } catch (Exception ex) {
                log.warn("Failed pushing private game state to user={} room={}", seat.getUsername(), room.getCode(), ex);
            }
        }
    }

    @Override
    public void sendUserError(String username, String code, String message) {
        if (username == null) return;
        messagingTemplate.convertAndSendToUser(
                username,
                "/queue/errors",
                Map.of(
                        "code", code,
                        "message", message,
                        "timestamp", Instant.now().toString()
                )
        );
    }
}
