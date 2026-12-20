package com.cardarena.cards;

import java.util.Comparator;
import java.util.List;

/**
 * Automatic hand sorter: alternating black/red suits (Spades, Hearts, Clubs, Diamonds)
 * with trump suit promoted to the left when known, and descending rank within each suit.
 */
public final class HandSorter {

    private HandSorter() {}

    public static List<Card> sort(List<Card> hand, Suit trumpSuit) {
        Comparator<Card> comparator = Comparator
                .comparingInt((Card c) -> suitPriority(c.suit(), trumpSuit))
                .thenComparingInt(c -> -c.rank().getValue());
        return hand.stream().sorted(comparator).toList();
    }

    private static int suitPriority(Suit suit, Suit trumpSuit) {
        if (trumpSuit != null && suit == trumpSuit) {
            return -1;
        }
        return suit.getDisplayOrder();
    }
}
