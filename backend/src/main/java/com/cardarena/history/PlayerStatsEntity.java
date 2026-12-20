package com.cardarena.history;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "player_stats")
public class PlayerStatsEntity {

    @Id
    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "games_played", nullable = false)
    private int gamesPlayed;

    @Column(name = "games_won", nullable = false)
    private int gamesWon;

    @Column(name = "games_lost", nullable = false)
    private int gamesLost;

    @Column(name = "mindi_played", nullable = false)
    private int mindiPlayed;

    @Column(name = "mindi_won", nullable = false)
    private int mindiWon;

    @Column(name = "mindi_kots", nullable = false)
    private int mindiKots;

    @Column(name = "black_three_played", nullable = false)
    private int blackThreePlayed;

    @Column(name = "black_three_won", nullable = false)
    private int blackThreeWon;

    @Column(name = "total_points", nullable = false)
    private int totalPoints;

    @Column(name = "current_streak", nullable = false)
    private int currentStreak;

    @Column(name = "best_streak", nullable = false)
    private int bestStreak;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PlayerStatsEntity() {}

    public PlayerStatsEntity(UUID userId) {
        this.userId = userId;
        this.updatedAt = Instant.now();
    }

    public void recordMatch(String gameType, boolean won, boolean kot, int points) {
        this.gamesPlayed++;
        if (won) {
            this.gamesWon++;
            this.currentStreak++;
            if (this.currentStreak > this.bestStreak) {
                this.bestStreak = this.currentStreak;
            }
        } else {
            this.gamesLost++;
            this.currentStreak = 0;
        }
        if ("MINDI".equalsIgnoreCase(gameType)) {
            this.mindiPlayed++;
            if (won) this.mindiWon++;
            if (kot) this.mindiKots++;
        } else if ("BLACK_THREE".equalsIgnoreCase(gameType)) {
            this.blackThreePlayed++;
            if (won) this.blackThreeWon++;
        }
        this.totalPoints += points;
        this.updatedAt = Instant.now();
    }

    public UUID getUserId() { return userId; }
    public int getGamesPlayed() { return gamesPlayed; }
    public int getGamesWon() { return gamesWon; }
    public int getGamesLost() { return gamesLost; }
    public int getMindiPlayed() { return mindiPlayed; }
    public int getMindiWon() { return mindiWon; }
    public int getMindiKots() { return mindiKots; }
    public int getBlackThreePlayed() { return blackThreePlayed; }
    public int getBlackThreeWon() { return blackThreeWon; }
    public int getTotalPoints() { return totalPoints; }
    public int getCurrentStreak() { return currentStreak; }
    public int getBestStreak() { return bestStreak; }
    public Instant getUpdatedAt() { return updatedAt; }
}
