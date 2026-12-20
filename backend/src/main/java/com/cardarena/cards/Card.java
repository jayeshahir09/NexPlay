package com.cardarena.cards;

import java.util.Objects;

public record Card(Suit suit, Rank rank) {

    public Card {
        Objects.requireNonNull(suit, "suit must not be null");
        Objects.requireNonNull(rank, "rank must not be null");
    }

    public String code() {
        return suit.getCode() + rank.getLabel();
    }

    public static Card fromCode(String code) {
        if (code == null || code.trim().length() < 2) {
            throw new IllegalArgumentException("Invalid card code: " + code);
        }
        String trimmed = code.trim().toUpperCase();
        Suit suit = Suit.fromCode(trimmed.substring(0, 1));
        Rank rank = Rank.fromLabel(trimmed.substring(1));
        return new Card(suit, rank);
    }

    public boolean isBlackThree() {
        return suit == Suit.SPADES && rank == Rank.THREE;
    }

    public boolean isMindi() {
        return rank == Rank.TEN;
    }

    @Override
    public String toString() {
        return code();
    }
}
