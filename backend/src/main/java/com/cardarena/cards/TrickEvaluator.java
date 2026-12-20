package com.cardarena.cards;

import java.util.List;

public final class TrickEvaluator {

    private TrickEvaluator() {}

    public record TrickPlay(int seatIndex, Card card) {}

    public static int determineWinnerSeat(List<TrickPlay> plays, Suit trumpSuit) {
        if (plays == null || plays.isEmpty()) {
            throw new IllegalArgumentException("Trick must contain at least one play.");
        }
        Suit leadSuit = plays.getFirst().card().suit();
        TrickPlay best = plays.getFirst();

        for (int i = 1; i < plays.size(); i++) {
            TrickPlay candidate = plays.get(i);
            if (beats(candidate.card(), best.card(), leadSuit, trumpSuit)) {
                best = candidate;
            }
        }
        return best.seatIndex();
    }

    private static boolean beats(Card candidate, Card currentBest, Suit leadSuit, Suit trumpSuit) {
        boolean candidateTrump = trumpSuit != null && candidate.suit() == trumpSuit;
        boolean bestTrump = trumpSuit != null && currentBest.suit() == trumpSuit;

        if (candidateTrump && !bestTrump) {
            return true;
        }
        if (!candidateTrump && bestTrump) {
            return false;
        }
        if (candidateTrump) {
            return candidate.rank().getValue() >= currentBest.rank().getValue();
        }
        if (candidate.suit() == leadSuit && currentBest.suit() != leadSuit) {
            return true;
        }
        if (candidate.suit() == leadSuit && currentBest.suit() == leadSuit) {
            return candidate.rank().getValue() >= currentBest.rank().getValue();
        }
        return false;
    }

    public static List<Card> legalCards(List<Card> hand, Suit leadSuit) {
        if (leadSuit == null) {
            return List.copyOf(hand);
        }
        List<Card> matching = hand.stream().filter(c -> c.suit() == leadSuit).toList();
        return matching.isEmpty() ? List.copyOf(hand) : matching;
    }
}
