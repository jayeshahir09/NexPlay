package com.cardarena.history;

import com.cardarena.auth.User;
import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "match_players")
public class MatchPlayerEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private MatchEntity match;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @Column(name = "seat_index", nullable = false)
    private int seatIndex;

    @Column(name = "display_name", nullable = false, length = 40)
    private String displayName;

    @Column(name = "is_bot", nullable = false)
    private boolean bot;

    @Column(nullable = false, length = 20)
    private String team;

    @Column(nullable = false)
    private int score;

    @Column(name = "mindis_won", nullable = false)
    private int mindisWon;

    @Column(name = "tricks_won", nullable = false)
    private int tricksWon;

    @Column(nullable = false)
    private boolean won;

    @Column(name = "is_kot", nullable = false)
    private boolean kot;

    protected MatchPlayerEntity() {}

    public MatchPlayerEntity(
            UUID id,
            MatchEntity match,
            User user,
            int seatIndex,
            String displayName,
            boolean bot,
            String team,
            int score,
            int mindisWon,
            int tricksWon,
            boolean won,
            boolean kot
    ) {
        this.id = id;
        this.match = match;
        this.user = user;
        this.seatIndex = seatIndex;
        this.displayName = displayName;
        this.bot = bot;
        this.team = team;
        this.score = score;
        this.mindisWon = mindisWon;
        this.tricksWon = tricksWon;
        this.won = won;
        this.kot = kot;
    }

    public UUID getId() { return id; }
    public MatchEntity getMatch() { return match; }
    public User getUser() { return user; }
    public int getSeatIndex() { return seatIndex; }
    public String getDisplayName() { return displayName; }
    public boolean isBot() { return bot; }
    public String getTeam() { return team; }
    public int getScore() { return score; }
    public int getMindisWon() { return mindisWon; }
    public int getTricksWon() { return tricksWon; }
    public boolean isWon() { return won; }
    public boolean isKot() { return kot; }
}
