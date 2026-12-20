package com.cardarena.history;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "matches")
public class MatchEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "room_code", nullable = false, length = 12)
    private String roomCode;

    @Column(name = "game_type", nullable = false, length = 24)
    private String gameType;

    @Column(nullable = false, length = 32)
    private String variant;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "winning_side", length = 32)
    private String winningSide;

    @Column(length = 255)
    private String summary;

    @Column(name = "rounds_played", nullable = false)
    private int roundsPlayed;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "ended_at", nullable = false)
    private Instant endedAt;

    @Column(name = "metadata_json", columnDefinition = "TEXT")
    private String metadataJson;

    protected MatchEntity() {}

    public MatchEntity(
            UUID id,
            String roomCode,
            String gameType,
            String variant,
            String status,
            String winningSide,
            String summary,
            int roundsPlayed,
            Instant startedAt,
            Instant endedAt,
            String metadataJson
    ) {
        this.id = id;
        this.roomCode = roomCode;
        this.gameType = gameType;
        this.variant = variant;
        this.status = status;
        this.winningSide = winningSide;
        this.summary = summary;
        this.roundsPlayed = roundsPlayed;
        this.startedAt = startedAt;
        this.endedAt = endedAt;
        this.metadataJson = metadataJson;
    }

    public UUID getId() { return id; }
    public String getRoomCode() { return roomCode; }
    public String getGameType() { return gameType; }
    public String getVariant() { return variant; }
    public String getStatus() { return status; }
    public String getWinningSide() { return winningSide; }
    public String getSummary() { return summary; }
    public int getRoundsPlayed() { return roundsPlayed; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getEndedAt() { return endedAt; }
}
