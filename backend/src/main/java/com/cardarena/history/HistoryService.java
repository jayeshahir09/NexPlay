package com.cardarena.history;

import com.cardarena.auth.User;
import com.cardarena.auth.UserRepository;
import com.cardarena.games.common.GameResult;
import com.cardarena.games.common.GameType;
import com.cardarena.games.common.GameVariant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class HistoryService {

    private static final Logger log = LoggerFactory.getLogger(HistoryService.class);

    private final MatchRepository matchRepository;
    private final MatchPlayerRepository matchPlayerRepository;
    private final PlayerStatsRepository playerStatsRepository;
    private final UserRepository userRepository;

    public HistoryService(
            MatchRepository matchRepository,
            MatchPlayerRepository matchPlayerRepository,
            PlayerStatsRepository playerStatsRepository,
            UserRepository userRepository
    ) {
        this.matchRepository = matchRepository;
        this.matchPlayerRepository = matchPlayerRepository;
        this.playerStatsRepository = playerStatsRepository;
        this.userRepository = userRepository;
    }

    public record SeatParticipant(int seatIndex, UUID userId, String displayName, boolean bot) {}

    public record MatchHistoryItem(
            UUID matchId,
            String roomCode,
            String gameType,
            String variant,
            String winningSide,
            String summary,
            boolean youWon,
            boolean yourKot,
            int yourScore,
            int yourTricks,
            int yourMindis,
            Instant endedAt,
            List<MatchParticipantView> participants
    ) {}

    public record MatchParticipantView(
            int seatIndex,
            String displayName,
            boolean bot,
            String team,
            int score,
            int mindisWon,
            int tricksWon,
            boolean won
    ) {}

    public record StatsView(
            int gamesPlayed,
            int gamesWon,
            int gamesLost,
            double winRate,
            int mindiPlayed,
            int mindiWon,
            int mindiKots,
            int blackThreePlayed,
            int blackThreeWon,
            int totalPoints,
            int currentStreak,
            int bestStreak
    ) {}

    public record LeaderboardEntry(
            int rank,
            String username,
            String displayName,
            String avatarColor,
            int gamesPlayed,
            int gamesWon,
            int mindiKots,
            int totalPoints
    ) {}

    @Transactional
    public void recordCompletedMatch(
            String roomCode,
            GameType gameType,
            GameVariant variant,
            Instant startedAt,
            List<SeatParticipant> participants,
            GameResult result
    ) {
        UUID matchId = UUID.randomUUID();
        MatchEntity match = new MatchEntity(
                matchId,
                roomCode,
                gameType.name(),
                variant.name(),
                "COMPLETED",
                result.winningSide(),
                result.summary(),
                result.roundsPlayed(),
                startedAt,
                Instant.now(),
                null
        );
        matchRepository.save(match);

        for (GameResult.SeatResult sr : result.seats()) {
            SeatParticipant sp = participants.stream()
                    .filter(p -> p.seatIndex() == sr.seatIndex())
                    .findFirst()
                    .orElse(null);
            if (sp == null) continue;

            User user = (!sp.bot() && sp.userId() != null)
                    ? userRepository.findById(sp.userId()).orElse(null)
                    : null;

            matchPlayerRepository.save(new MatchPlayerEntity(
                    UUID.randomUUID(),
                    match,
                    user,
                    sr.seatIndex(),
                    sp.displayName(),
                    sp.bot(),
                    sr.team(),
                    sr.score(),
                    sr.mindisWon(),
                    sr.tricksWon(),
                    sr.won(),
                    sr.kot()
            ));

            if (user != null) {
                PlayerStatsEntity stats = playerStatsRepository.findById(user.getId())
                        .orElseGet(() -> new PlayerStatsEntity(user.getId()));
                stats.recordMatch(gameType.name(), sr.won(), sr.kot(), sr.score());
                playerStatsRepository.save(stats);
            }
        }
        log.info("Persisted completed match id={} room={} type={} winner={}",
                matchId, roomCode, gameType, result.winningSide());
    }

    @Transactional(readOnly = true)
    public List<MatchHistoryItem> getHistoryForUser(UUID userId, String gameTypeFilter) {
        List<MatchPlayerEntity> myEntries = matchPlayerRepository.findRecentForUser(userId);
        if (gameTypeFilter != null && !gameTypeFilter.isBlank() && !"ALL".equalsIgnoreCase(gameTypeFilter)) {
            myEntries = myEntries.stream()
                    .filter(mp -> mp.getMatch().getGameType().equalsIgnoreCase(gameTypeFilter))
                    .toList();
        }
        if (myEntries.isEmpty()) {
            return List.of();
        }
        List<UUID> matchIds = myEntries.stream().map(mp -> mp.getMatch().getId()).toList();
        Map<UUID, List<MatchPlayerEntity>> byMatch = matchPlayerRepository.findByMatchIds(matchIds).stream()
                .collect(Collectors.groupingBy(mp -> mp.getMatch().getId()));

        List<MatchHistoryItem> items = new ArrayList<>(myEntries.size());
        for (MatchPlayerEntity mine : myEntries) {
            MatchEntity m = mine.getMatch();
            List<MatchParticipantView> parts = byMatch.getOrDefault(m.getId(), List.of()).stream()
                    .map(p -> new MatchParticipantView(
                            p.getSeatIndex(),
                            p.getDisplayName(),
                            p.isBot(),
                            p.getTeam(),
                            p.getScore(),
                            p.getMindisWon(),
                            p.getTricksWon(),
                            p.isWon()
                    ))
                    .toList();
            items.add(new MatchHistoryItem(
                    m.getId(),
                    m.getRoomCode(),
                    m.getGameType(),
                    m.getVariant(),
                    m.getWinningSide(),
                    m.getSummary(),
                    mine.isWon(),
                    mine.isKot(),
                    mine.getScore(),
                    mine.getTricksWon(),
                    mine.getMindisWon(),
                    m.getEndedAt(),
                    parts
            ));
        }
        return items;
    }

    @Transactional(readOnly = true)
    public StatsView getStatsForUser(UUID userId) {
        PlayerStatsEntity s = playerStatsRepository.findById(userId)
                .orElseGet(() -> new PlayerStatsEntity(userId));
        double winRate = s.getGamesPlayed() == 0
                ? 0.0
                : Math.round((s.getGamesWon() * 1000.0) / s.getGamesPlayed()) / 10.0;
        return new StatsView(
                s.getGamesPlayed(),
                s.getGamesWon(),
                s.getGamesLost(),
                winRate,
                s.getMindiPlayed(),
                s.getMindiWon(),
                s.getMindiKots(),
                s.getBlackThreePlayed(),
                s.getBlackThreeWon(),
                s.getTotalPoints(),
                s.getCurrentStreak(),
                s.getBestStreak()
        );
    }

    @Transactional(readOnly = true)
    public List<LeaderboardEntry> getLeaderboard(int limit) {
        int clamped = Math.max(1, Math.min(limit, 50));
        List<PlayerStatsEntity> top = playerStatsRepository
                .findAllByOrderByGamesWonDescTotalPointsDesc(PageRequest.of(0, clamped));
        List<UUID> userIds = top.stream().map(PlayerStatsEntity::getUserId).toList();
        Map<UUID, User> users = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u));

        List<LeaderboardEntry> entries = new ArrayList<>(top.size());
        int rank = 1;
        for (PlayerStatsEntity st : top) {
            User u = users.get(st.getUserId());
            if (u == null) continue;
            entries.add(new LeaderboardEntry(
                    rank++,
                    u.getUsername(),
                    u.getDisplayName(),
                    u.getAvatarColor(),
                    st.getGamesPlayed(),
                    st.getGamesWon(),
                    st.getMindiKots(),
                    st.getTotalPoints()
            ));
        }
        return entries;
    }
}
