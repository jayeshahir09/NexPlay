package com.cardarena.rooms;

import com.cardarena.games.common.GameEngine;
import com.cardarena.games.common.GameType;
import com.cardarena.games.common.GameVariant;
import com.cardarena.games.common.PlayerGameView;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class RoomDtos {

    private RoomDtos() {}

    public record CreateRoomRequest(
            GameType gameType,
            GameVariant variant,
            Boolean isPublic,
            Boolean quickBotMatch,
            Integer maxPlayers
    ) {}

    public record SeatView(
            int seatIndex,
            UUID userId,
            String username,
            String displayName,
            String avatarColor,
            boolean bot,
            boolean connected
    ) {}

    public record RoomSummary(
            String code,
            GameType gameType,
            GameVariant variant,
            RoomStatus status,
            String hostDisplayName,
            int playerCount,
            int maxPlayers,
            int humanCount,
            boolean isPublic,
            Instant createdAt
    ) {}

    public record RoomStateResponse(
            String code,
            GameType gameType,
            GameVariant variant,
            RoomStatus status,
            UUID hostUserId,
            boolean isPublic,
            int maxPlayers,
            int yourSeat,
            List<SeatView> seats,
            PlayerGameView game,
            List<ChatMessage> recentChat
    ) {}

    public record ChatMessage(
            String id,
            String senderUsername,
            String senderDisplayName,
            String senderColor,
            String text,
            Instant timestamp
    ) {}

    public record ChatSendRequest(String text) {}

    public record VoiceSignal(
            String type,
            String fromUsername,
            String toUsername,
            Boolean muted,
            Object payload
    ) {}

    public enum RoomStatus {
        WAITING,
        IN_GAME,
        COMPLETED
    }
}
