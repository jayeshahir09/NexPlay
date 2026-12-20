package com.cardarena.rooms;

import com.cardarena.cards.Deck;
import com.cardarena.games.common.GameEngine;
import com.cardarena.games.common.GameType;
import com.cardarena.games.common.GameVariant;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class GameRoom {

    private final String code;
    private final GameType gameType;
    private final GameVariant variant;
    private final boolean isPublic;
    private final int maxPlayers;
    private final Instant createdAt;
    private final RoomSeat[] seats;
    private final List<RoomDtos.ChatMessage> chatHistory = new ArrayList<>();
    private final Object lock = new Object();

    private UUID hostUserId;
    private RoomDtos.RoomStatus status = RoomDtos.RoomStatus.WAITING;
    private int dealerSeat = 0;
    private GameEngine engine;
    private Instant startedAt;
    private boolean resultPersisted = false;
    private long turnEpoch = 0L;
    private Long turnDeadlineEpochMs = null;

    public GameRoom(String code, GameType gameType, GameVariant variant, boolean isPublic, UUID hostUserId) {
        this(code, gameType, variant, isPublic, hostUserId, Deck.MIN_PLAYERS);
    }

    public GameRoom(String code, GameType gameType, GameVariant variant, boolean isPublic, UUID hostUserId, int maxPlayers) {
        this.code = code;
        this.gameType = gameType;
        this.variant = variant;
        this.isPublic = isPublic;
        this.maxPlayers = Math.max(Deck.MIN_PLAYERS, Math.min(Deck.MAX_PLAYERS, maxPlayers));
        this.seats = new RoomSeat[this.maxPlayers];
        this.hostUserId = hostUserId;
        this.createdAt = Instant.now();
    }

    public String getCode() { return code; }
    public GameType getGameType() { return gameType; }
    public GameVariant getVariant() { return variant; }
    public boolean isPublic() { return isPublic; }
    public int getMaxPlayers() { return maxPlayers; }
    public Instant getCreatedAt() { return createdAt; }
    public Object getLock() { return lock; }

    public UUID getHostUserId() { return hostUserId; }
    public void setHostUserId(UUID hostUserId) { this.hostUserId = hostUserId; }

    public RoomDtos.RoomStatus getStatus() { return status; }
    public void setStatus(RoomDtos.RoomStatus status) { this.status = status; }

    public int getDealerSeat() { return dealerSeat; }
    public void advanceDealer() { this.dealerSeat = (this.dealerSeat + 1) % maxPlayers; }

    public GameEngine getEngine() { return engine; }
    public void setEngine(GameEngine engine) { this.engine = engine; }

    public Instant getStartedAt() { return startedAt; }
    public void setStartedAt(Instant startedAt) { this.startedAt = startedAt; }

    public boolean isResultPersisted() { return resultPersisted; }
    public void setResultPersisted(boolean resultPersisted) { this.resultPersisted = resultPersisted; }

    public long nextTurnEpoch() { return ++turnEpoch; }
    public long getTurnEpoch() { return turnEpoch; }

    public Long getTurnDeadlineEpochMs() { return turnDeadlineEpochMs; }
    public void setTurnDeadlineEpochMs(Long turnDeadlineEpochMs) { this.turnDeadlineEpochMs = turnDeadlineEpochMs; }

    public RoomSeat getSeat(int index) {
        if (index < 0 || index >= maxPlayers) return null;
        return seats[index];
    }

    public void setSeat(int index, RoomSeat seat) {
        if (index >= 0 && index < maxPlayers) {
            seats[index] = seat;
        }
    }

    public void addChatMessage(RoomDtos.ChatMessage msg) {
        chatHistory.add(msg);
        while (chatHistory.size() > 50) {
            chatHistory.removeFirst();
        }
    }

    public List<RoomDtos.ChatMessage> getChatHistory() {
        return List.copyOf(chatHistory);
    }

    public int findSeatByUserId(UUID userId) {
        if (userId == null) return -1;
        for (int i = 0; i < maxPlayers; i++) {
            if (seats[i] != null && !seats[i].isBot() && userId.equals(seats[i].getUserId())) {
                return i;
            }
        }
        return -1;
    }

    public int findSeatByUsername(String username) {
        if (username == null) return -1;
        for (int i = 0; i < maxPlayers; i++) {
            if (seats[i] != null && !seats[i].isBot() && username.equalsIgnoreCase(seats[i].getUsername())) {
                return i;
            }
        }
        return -1;
    }

    public int findFirstEmptySeat() {
        for (int i = 0; i < maxPlayers; i++) {
            if (seats[i] == null) return i;
        }
        return -1;
    }

    public int playerCount() {
        int c = 0;
        for (RoomSeat s : seats) if (s != null) c++;
        return c;
    }

    public int humanCount() {
        int c = 0;
        for (RoomSeat s : seats) if (s != null && !s.isBot()) c++;
        return c;
    }

    public List<RoomDtos.SeatView> toSeatViews() {
        List<RoomDtos.SeatView> views = new ArrayList<>(maxPlayers);
        for (int i = 0; i < maxPlayers; i++) {
            RoomSeat s = seats[i];
            if (s != null) {
                views.add(new RoomDtos.SeatView(
                        i, s.getUserId(), s.getUsername(), s.getDisplayName(),
                        s.getAvatarColor(), s.isBot(), s.isConnected()
                ));
            }
        }
        return views;
    }

    public String hostDisplayName() {
        for (RoomSeat s : seats) {
            if (s != null && !s.isBot() && hostUserId != null && hostUserId.equals(s.getUserId())) {
                return s.getDisplayName();
            }
        }
        return "Player";
    }

    public static class RoomSeat {
        private final UUID userId;
        private final String username;
        private String displayName;
        private final String avatarColor;
        private final boolean bot;
        private boolean connected;
        private Instant disconnectedAt;

        public RoomSeat(UUID userId, String username, String displayName, String avatarColor, boolean bot) {
            this.userId = userId;
            this.username = username;
            this.displayName = displayName;
            this.avatarColor = avatarColor;
            this.bot = bot;
            this.connected = true;
        }

        public UUID getUserId() { return userId; }
        public String getUsername() { return username; }
        public String getDisplayName() { return displayName; }
        public void setDisplayName(String displayName) { this.displayName = displayName; }
        public String getAvatarColor() { return avatarColor; }
        public boolean isBot() { return bot; }
        public boolean isConnected() { return connected; }
        public Instant getDisconnectedAt() { return disconnectedAt; }

        public void setConnected(boolean connected) {
            this.connected = connected;
            this.disconnectedAt = connected ? null : Instant.now();
        }
    }
}
