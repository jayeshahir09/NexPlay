package com.cardarena.rooms;

import com.cardarena.auth.AuthService;
import com.cardarena.auth.User;
import com.cardarena.common.api.ApiException;
import com.cardarena.games.blackthree.BlackThreeGameEngine;
import com.cardarena.games.common.GameActionRequest;
import com.cardarena.games.common.GameEngine;
import com.cardarena.games.common.GameType;
import com.cardarena.games.common.GameVariant;
import com.cardarena.games.mindi.MindiGameEngine;
import com.cardarena.history.HistoryService;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

@Service
public class RoomService {

    private static final Logger log = LoggerFactory.getLogger(RoomService.class);
    public static final int TURN_TIMER_SECONDS = 15;
    private static final long TRICK_REVEAL_GRACE_MS = 2_400L;
    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final String[] BOT_NAMES = {
            "Aarav (Bot)", "Diya (Bot)", "Kabir (Bot)", "Meera (Bot)",
            "Rohan (Bot)", "Anaya (Bot)", "Vikram (Bot)", "Priya (Bot)"
    };
    private static final String[] BOT_COLORS = {
            "#38bdf8", "#f59e0b", "#a855f7", "#f43f5e",
            "#34d399", "#fb923c", "#818cf8", "#2dd4bf"
    };

    private final ConcurrentHashMap<String, GameRoom> rooms = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final ScheduledExecutorService botScheduler = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "card-arena-bot");
        t.setDaemon(true);
        return t;
    });

    private final AuthService authService;
    private final HistoryService historyService;
    private final RoomEventPublisher eventPublisher;

    public RoomService(
            AuthService authService,
            HistoryService historyService,
            RoomEventPublisher eventPublisher
    ) {
        this.authService = authService;
        this.historyService = historyService;
        this.eventPublisher = eventPublisher;
    }

    @PreDestroy
    void shutdown() {
        botScheduler.shutdownNow();
    }

    public RoomDtos.RoomStateResponse createRoom(UUID userId, RoomDtos.CreateRoomRequest request) {
        User host = authService.getUserEntity(userId);
        GameType gameType = request.gameType() == null ? GameType.MINDI : request.gameType();
        GameVariant variant = normalizeVariant(gameType, request.variant());
        boolean isPublic = request.isPublic() == null || request.isPublic();
        int maxPlayers = request.maxPlayers() == null ? 4 : request.maxPlayers();
        if (maxPlayers < 4 || maxPlayers > 8) {
            throw ApiException.badRequest("INVALID_PLAYER_COUNT", "Player count must be between 4 and 8.");
        }
        if (gameType == GameType.MINDI && maxPlayers % 2 != 0) {
            throw ApiException.badRequest("MINDI_REQUIRES_EVEN_PLAYERS", "Mindi requires an even number of players (4, 6, or 8).");
        }

        String code = generateUniqueCode();
        GameRoom room = new GameRoom(code, gameType, variant, isPublic, host.getId(), maxPlayers);
        room.setSeat(0, new GameRoom.RoomSeat(
                host.getId(), host.getUsername(), host.getDisplayName(), host.getAvatarColor(), false
        ));
        rooms.put(code, room);
        log.info("Created room code={} type={} variant={} maxPlayers={} host={}", code, gameType, variant, maxPlayers, host.getUsername());

        if (Boolean.TRUE.equals(request.quickBotMatch())) {
            synchronized (room.getLock()) {
                fillBotsAndStartLocked(room);
            }
        }

        return toResponse(room, host.getId());
    }

    public List<RoomDtos.RoomSummary> listPublicRooms() {
        return rooms.values().stream()
                .filter(GameRoom::isPublic)
                .filter(r -> r.getStatus() == RoomDtos.RoomStatus.WAITING)
                .sorted(Comparator.comparing(GameRoom::getCreatedAt).reversed())
                .map(r -> new RoomDtos.RoomSummary(
                        r.getCode(),
                        r.getGameType(),
                        r.getVariant(),
                        r.getStatus(),
                        r.hostDisplayName(),
                        r.playerCount(),
                        r.getMaxPlayers(),
                        r.humanCount(),
                        r.isPublic(),
                        r.getCreatedAt()
                ))
                .toList();
    }

    public RoomDtos.RoomStateResponse getRoomState(String rawCode, UUID userId) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            int seat = room.findSeatByUserId(userId);
            if (seat < 0 && room.getStatus() != RoomDtos.RoomStatus.WAITING) {
                throw ApiException.forbidden("NOT_ROOM_MEMBER", "You are not a player in this match.");
            }
            return toResponse(room, userId);
        }
    }

    public boolean isMember(String rawCode, String username) {
        GameRoom room = rooms.get(normalizeCode(rawCode));
        if (room == null) return false;
        synchronized (room.getLock()) {
            return room.findSeatByUsername(username) >= 0;
        }
    }

    public RoomDtos.ChatMessage postChatMessage(String rawCode, UUID userId, String rawText) {
        GameRoom room = requireRoom(rawCode);
        if (rawText == null || rawText.trim().isEmpty()) {
            throw ApiException.badRequest("EMPTY_MESSAGE", "Chat message cannot be empty.");
        }
        String trimmed = rawText.trim();
        if (trimmed.length() > 280) {
            trimmed = trimmed.substring(0, 280);
        }
        synchronized (room.getLock()) {
            int seat = room.findSeatByUserId(userId);
            if (seat < 0) {
                throw ApiException.forbidden("NOT_ROOM_MEMBER", "Only players in this room can chat.");
            }
            GameRoom.RoomSeat s = room.getSeat(seat);
            RoomDtos.ChatMessage msg = new RoomDtos.ChatMessage(
                    UUID.randomUUID().toString(),
                    s.getUsername(),
                    s.getDisplayName(),
                    s.getAvatarColor(),
                    trimmed,
                    Instant.now()
            );
            room.addChatMessage(msg);
            return msg;
        }
    }

    public List<RoomDtos.ChatMessage> getChatHistory(String rawCode, UUID userId) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            if (room.findSeatByUserId(userId) < 0) {
                throw ApiException.forbidden("NOT_ROOM_MEMBER", "Only players in this room can view chat.");
            }
            return room.getChatHistory();
        }
    }

    public RoomDtos.RoomStateResponse joinRoom(String rawCode, UUID userId) {
        GameRoom room = requireRoom(rawCode);
        User user = authService.getUserEntity(userId);
        synchronized (room.getLock()) {
            int existing = room.findSeatByUserId(userId);
            if (existing >= 0) {
                room.getSeat(existing).setConnected(true);
                eventPublisher.publishLobbyUpdate(room);
                return toResponse(room, userId);
            }
            if (room.getStatus() != RoomDtos.RoomStatus.WAITING) {
                throw ApiException.conflict("GAME_ALREADY_STARTED", "This room's match has already started.");
            }
            int empty = room.findFirstEmptySeat();
            if (empty < 0) {
                throw ApiException.conflict("ROOM_FULL", "This room already has " + room.getMaxPlayers() + " players.");
            }
            room.setSeat(empty, new GameRoom.RoomSeat(
                    user.getId(), user.getUsername(), user.getDisplayName(), user.getAvatarColor(), false
            ));
            log.info("User {} joined room {} at seat {}", user.getUsername(), room.getCode(), empty);
            eventPublisher.publishLobbyUpdate(room);
            return toResponse(room, userId);
        }
    }

    public RoomDtos.RoomStateResponse addBot(String rawCode, UUID userId) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            requireHost(room, userId);
            if (room.getStatus() != RoomDtos.RoomStatus.WAITING) {
                throw ApiException.conflict("INVALID_STATUS", "Bots can only be added before the game starts.");
            }
            int empty = room.findFirstEmptySeat();
            if (empty < 0) {
                throw ApiException.conflict("ROOM_FULL", "Room already has " + room.getMaxPlayers() + " seats filled.");
            }
            room.setSeat(empty, new GameRoom.RoomSeat(
                    null, "bot_" + empty, BOT_NAMES[empty], BOT_COLORS[empty], true
            ));
            eventPublisher.publishLobbyUpdate(room);
            return toResponse(room, userId);
        }
    }

    public RoomDtos.RoomStateResponse removeBot(String rawCode, UUID userId, int seatIndex) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            requireHost(room, userId);
            if (room.getStatus() != RoomDtos.RoomStatus.WAITING) {
                throw ApiException.conflict("INVALID_STATUS", "Cannot modify seats during an active game.");
            }
            if (seatIndex < 0 || seatIndex >= room.getMaxPlayers()) {
                throw ApiException.badRequest("INVALID_SEAT", "Seat index must be 0.." + (room.getMaxPlayers() - 1) + ".");
            }
            GameRoom.RoomSeat seat = room.getSeat(seatIndex);
            if (seat != null && seat.isBot()) {
                room.setSeat(seatIndex, null);
                eventPublisher.publishLobbyUpdate(room);
            }
            return toResponse(room, userId);
        }
    }

    public RoomDtos.RoomStateResponse leaveRoom(String rawCode, UUID userId) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            int seat = room.findSeatByUserId(userId);
            if (seat < 0) {
                throw ApiException.notFound("NOT_IN_ROOM", "You are not in this room.");
            }
            if (room.getStatus() == RoomDtos.RoomStatus.WAITING) {
                room.setSeat(seat, null);
                if (room.humanCount() == 0) {
                    rooms.remove(room.getCode());
                    log.info("Removed empty room {}", room.getCode());
                    return toResponse(room, userId);
                }
                if (userId.equals(room.getHostUserId())) {
                    for (int i = 0; i < room.getMaxPlayers(); i++) {
                        GameRoom.RoomSeat s = room.getSeat(i);
                        if (s != null && !s.isBot()) {
                            room.setHostUserId(s.getUserId());
                            break;
                        }
                    }
                }
            } else {
                // Mark disconnected so player can reconnect cleanly
                room.getSeat(seat).setConnected(false);
            }
            eventPublisher.publishLobbyUpdate(room);
            return toResponse(room, userId);
        }
    }

    public RoomDtos.RoomStateResponse startGame(String rawCode, UUID userId) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            requireHost(room, userId);
            if (room.playerCount() < room.getMaxPlayers()) {
                throw ApiException.conflict("NEED_MORE_PLAYERS",
                        room.getMaxPlayers() + " players (or bots) are required to start.");
            }
            startEngineLocked(room);
            scheduleNextTurnLocked(room, false);
            eventPublisher.publishLobbyUpdate(room);
            eventPublisher.publishGameState(room);
            return toResponse(room, userId);
        }
    }

    public RoomDtos.RoomStateResponse rematch(String rawCode, UUID userId) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            requireHost(room, userId);
            if (room.getStatus() != RoomDtos.RoomStatus.COMPLETED) {
                throw ApiException.conflict("MATCH_NOT_COMPLETE", "Wait for the current match to finish.");
            }
            room.advanceDealer();
            startEngineLocked(room);
            scheduleNextTurnLocked(room, false);
            eventPublisher.publishLobbyUpdate(room);
            eventPublisher.publishGameState(room);
            return toResponse(room, userId);
        }
    }

    public RoomDtos.RoomStateResponse applyAction(String rawCode, UUID userId, GameActionRequest action) {
        GameRoom room = requireRoom(rawCode);
        synchronized (room.getLock()) {
            int seat = room.findSeatByUserId(userId);
            if (seat < 0) {
                throw ApiException.forbidden("NOT_ROOM_MEMBER", "You are not a seated player in this room.");
            }
            if (room.getEngine() == null || room.getStatus() != RoomDtos.RoomStatus.IN_GAME) {
                throw ApiException.conflict("GAME_NOT_ACTIVE", "No active match is running in this room.");
            }
            room.getEngine().applyAction(seat, action);
            handlePostActionLocked(room);
            return toResponse(room, userId);
        }
    }

    public void updatePresence(String username, boolean connected) {
        for (GameRoom room : rooms.values()) {
            synchronized (room.getLock()) {
                int seat = room.findSeatByUsername(username);
                if (seat >= 0) {
                    room.getSeat(seat).setConnected(connected);
                    eventPublisher.publishLobbyUpdate(room);
                }
            }
        }
    }

    public void updatePlayerDisplayName(UUID userId, String newDisplayName) {
        if (userId == null || newDisplayName == null || newDisplayName.isBlank()) return;
        for (GameRoom room : rooms.values()) {
            synchronized (room.getLock()) {
                int seat = room.findSeatByUserId(userId);
                if (seat >= 0) {
                    room.getSeat(seat).setDisplayName(newDisplayName);
                    eventPublisher.publishLobbyUpdate(room);
                }
            }
        }
    }

    private void fillBotsAndStartLocked(GameRoom room) {
        for (int i = 0; i < room.getMaxPlayers(); i++) {
            if (room.getSeat(i) == null) {
                room.setSeat(i, new GameRoom.RoomSeat(
                        null, "bot_" + i, BOT_NAMES[i], BOT_COLORS[i], true
                ));
            }
        }
        startEngineLocked(room);
        scheduleNextTurnLocked(room, false);
        eventPublisher.publishLobbyUpdate(room);
        eventPublisher.publishGameState(room);
    }

    private void startEngineLocked(GameRoom room) {
        GameEngine engine = switch (room.getGameType()) {
            case MINDI -> new MindiGameEngine(room.getVariant(), room.getDealerSeat(), room.getMaxPlayers(), random);
            case BLACK_THREE -> new BlackThreeGameEngine(room.getDealerSeat(), room.getMaxPlayers(), random);
        };
        room.setEngine(engine);
        room.setStatus(RoomDtos.RoomStatus.IN_GAME);
        room.setStartedAt(Instant.now());
        room.setResultPersisted(false);
        log.info("Started {} ({}, {}P) match in room {}", room.getGameType(), room.getVariant(), room.getMaxPlayers(), room.getCode());
    }

    private void handlePostActionLocked(GameRoom room) {
        GameEngine engine = room.getEngine();
        boolean trickJustCompleted = engine.viewForSeat(0).currentTrick().isEmpty()
                && !engine.viewForSeat(0).lastTrick().isEmpty();

        if (engine.isCompleted() && !room.isResultPersisted()) {
            room.nextTurnEpoch();
            room.setTurnDeadlineEpochMs(null);
            room.setStatus(RoomDtos.RoomStatus.COMPLETED);
            room.setResultPersisted(true);
            persistResult(room, engine);
            eventPublisher.publishLobbyUpdate(room);
            eventPublisher.publishGameState(room);
            return;
        }
        scheduleNextTurnLocked(room, trickJustCompleted);
        eventPublisher.publishGameState(room);
    }

    private void scheduleNextTurnLocked(GameRoom room, boolean trickJustCompleted) {
        GameEngine engine = room.getEngine();
        long epoch = room.nextTurnEpoch();
        if (engine == null || engine.isCompleted()) {
            room.setTurnDeadlineEpochMs(null);
            return;
        }
        int turnSeat = engine.getCurrentTurnSeat();
        GameRoom.RoomSeat seat = room.getSeat(turnSeat);
        String code = room.getCode();
        if (seat != null && seat.isBot()) {
            room.setTurnDeadlineEpochMs(null);
            long botDelayMs = trickJustCompleted ? TRICK_REVEAL_GRACE_MS + 450L : 700L;
            botScheduler.schedule(() -> runBotStep(code, turnSeat, epoch), botDelayMs, TimeUnit.MILLISECONDS);
        } else {
            // Give human players a full 15 seconds (plus reveal buffer when a trick just ended)
            long totalDelayMs = (TURN_TIMER_SECONDS * 1000L) + (trickJustCompleted ? TRICK_REVEAL_GRACE_MS : 0L);
            room.setTurnDeadlineEpochMs(Instant.now().toEpochMilli() + totalDelayMs);
            botScheduler.schedule(() -> runTurnTimeout(code, turnSeat, epoch), totalDelayMs, TimeUnit.MILLISECONDS);
        }
    }

    private void runBotStep(String code, int expectedSeat, long expectedEpoch) {
        GameRoom room = rooms.get(code);
        if (room == null) return;
        synchronized (room.getLock()) {
            if (room.getTurnEpoch() != expectedEpoch) return;
            GameEngine engine = room.getEngine();
            if (engine == null || engine.isCompleted()) return;
            if (engine.getCurrentTurnSeat() != expectedSeat) return;
            GameRoom.RoomSeat seat = room.getSeat(expectedSeat);
            if (seat == null || !seat.isBot()) return;

            try {
                GameActionRequest botAction = engine.chooseBotAction(expectedSeat);
                engine.applyAction(expectedSeat, botAction);
                handlePostActionLocked(room);
            } catch (Exception ex) {
                log.error("Bot step failed in room={} seat={}", code, expectedSeat, ex);
            }
        }
    }

    private void runTurnTimeout(String code, int expectedSeat, long expectedEpoch) {
        GameRoom room = rooms.get(code);
        if (room == null) return;
        synchronized (room.getLock()) {
            if (room.getTurnEpoch() != expectedEpoch) return;
            GameEngine engine = room.getEngine();
            if (engine == null || engine.isCompleted()) return;
            if (engine.getCurrentTurnSeat() != expectedSeat) return;
            GameRoom.RoomSeat seat = room.getSeat(expectedSeat);
            if (seat == null || seat.isBot()) return;

            try {
                GameActionRequest autoAction = engine.chooseBotAction(expectedSeat);
                engine.applyAction(expectedSeat, autoAction);
                eventPublisher.sendUserError(seat.getUsername(), "AUTO_PLAYED", "Time's up (15s) — played automatically!");
                log.info("Auto-played timed-out turn room={} seat={} user={}", code, expectedSeat, seat.getUsername());
                handlePostActionLocked(room);
            } catch (Exception ex) {
                log.error("Turn timeout auto-play failed in room={} seat={}", code, expectedSeat, ex);
            }
        }
    }

    private void persistResult(GameRoom room, GameEngine engine) {
        try {
            List<HistoryService.SeatParticipant> participants = new ArrayList<>(room.getMaxPlayers());
            for (int i = 0; i < room.getMaxPlayers(); i++) {
                GameRoom.RoomSeat s = room.getSeat(i);
                if (s != null) {
                    participants.add(new HistoryService.SeatParticipant(i, s.getUserId(), s.getDisplayName(), s.isBot()));
                }
            }
            historyService.recordCompletedMatch(
                    room.getCode(),
                    room.getGameType(),
                    room.getVariant(),
                    room.getStartedAt() != null ? room.getStartedAt() : Instant.now(),
                    participants,
                    engine.getResult()
            );
        } catch (Exception ex) {
            log.error("Failed to persist completed match for room={}", room.getCode(), ex);
        }
    }

    private GameRoom requireRoom(String rawCode) {
        GameRoom room = rooms.get(normalizeCode(rawCode));
        if (room == null) {
            throw ApiException.notFound("ROOM_NOT_FOUND", "Room " + normalizeCode(rawCode) + " does not exist.");
        }
        return room;
    }

    private void requireHost(GameRoom room, UUID userId) {
        if (!userId.equals(room.getHostUserId())) {
            throw ApiException.forbidden("HOST_ONLY", "Only the room host can perform this action.");
        }
    }

    private GameVariant normalizeVariant(GameType gameType, GameVariant requested) {
        if (gameType == GameType.BLACK_THREE) {
            return GameVariant.STANDARD_250;
        }
        if (requested == GameVariant.HIDE_TRUMP) {
            return GameVariant.HIDE_TRUMP;
        }
        return GameVariant.CUT_TRUMP;
    }

    private String generateUniqueCode() {
        for (int attempt = 0; attempt < 25; attempt++) {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) {
                sb.append(CODE_CHARS.charAt(random.nextInt(CODE_CHARS.length())));
            }
            String code = sb.toString();
            if (!rooms.containsKey(code)) {
                return code;
            }
        }
        throw new IllegalStateException("Could not generate unique room code.");
    }

    private String normalizeCode(String rawCode) {
        return rawCode == null ? "" : rawCode.trim().toUpperCase(Locale.ROOT);
    }

    private RoomDtos.RoomStateResponse toResponse(GameRoom room, UUID userId) {
        int yourSeat = room.findSeatByUserId(userId);
        return new RoomDtos.RoomStateResponse(
                room.getCode(),
                room.getGameType(),
                room.getVariant(),
                room.getStatus(),
                room.getHostUserId(),
                room.isPublic(),
                room.getMaxPlayers(),
                yourSeat,
                room.toSeatViews(),
                (room.getEngine() != null && yourSeat >= 0)
                        ? room.getEngine().viewForSeat(yourSeat).withTurnDeadline(room.getTurnDeadlineEpochMs(), TURN_TIMER_SECONDS)
                        : null,
                yourSeat >= 0 ? room.getChatHistory() : List.of()
        );
    }
}
