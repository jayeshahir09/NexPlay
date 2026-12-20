package com.cardarena.games.common;

import java.util.List;
import java.util.Map;

/**
 * Sanitized per-seat snapshot pushed to a single player.
 * Never includes another player's hand cards or unrevealed hidden trump / partner identity.
 */
public record PlayerGameView(
        GameType gameType,
        GameVariant variant,
        GamePhase phase,
        int playerCount,
        int totalTricks,
        int totalMindis,
        int deckCount,
        int removedCardsCount,
        String removedCardsSummary,
        boolean teamMode,
        int viewerSeat,
        int dealerSeat,
        int currentTurnSeat,
        int trickNumber,
        String trumpSuit,
        boolean trumpRevealed,
        String leadSuit,
        Long turnDeadlineEpochMs,
        Integer turnDurationSeconds,
        List<String> yourHand,
        List<String> legalCards,
        List<TrickCardView> currentTrick,
        List<TrickCardView> lastTrick,
        Integer lastTrickWinnerSeat,
        int[] handCounts,
        int[] tricksWon,
        int[] mindisWon,
        List<List<String>> capturedMindisBySeat,
        int[] teamMindis,
        int[] teamTricks,
        List<List<String>> teamCapturedMindis,
        BlackThreeMeta blackThree,
        List<String> eventLog,
        GameResult result
) {
    public PlayerGameView withTurnDeadline(Long deadlineEpochMs, Integer durationSeconds) {
        return new PlayerGameView(
                gameType, variant, phase, playerCount, totalTricks, totalMindis,
                deckCount, removedCardsCount, removedCardsSummary, teamMode,
                viewerSeat, dealerSeat, currentTurnSeat, trickNumber,
                trumpSuit, trumpRevealed, leadSuit, deadlineEpochMs, durationSeconds,
                yourHand, legalCards, currentTrick, lastTrick, lastTrickWinnerSeat,
                handCounts, tricksWon, mindisWon, capturedMindisBySeat,
                teamMindis, teamTricks, teamCapturedMindis,
                blackThree, eventLog, result
        );
    }

    public record TrickCardView(int seatIndex, String cardCode) {}

    public record BlackThreeMeta(
            int minBid,
            int maxPoints,
            int currentHighestBid,
            Integer highestBidderSeat,
            Map<Integer, String> bidHistory,
            int minNextBid,
            int requiredPartnerCount,
            String calledPartnerCard,
            List<String> calledPartnerCards,
            Integer revealedPartnerSeat,
            List<Integer> revealedPartnerSeats,
            int[] capturedPoints,
            boolean teamsCombined,
            int bidderTeamPoints,
            int defenderTeamPoints
    ) {}
}
