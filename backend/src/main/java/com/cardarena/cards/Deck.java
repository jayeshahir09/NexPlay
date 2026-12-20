package com.cardarena.cards;

import com.cardarena.games.common.GameType;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Collectors;

public final class Deck {

    public static final int MIN_PLAYERS = 4;
    public static final int MAX_PLAYERS = 8;
    public static final int MAX_CARDS_PER_PLAYER = 16;

    private static final SecureRandom DEFAULT_RANDOM = new SecureRandom();
    private static final List<Suit> REMOVAL_SUIT_ORDER = List.of(Suit.CLUBS, Suit.DIAMONDS, Suit.HEARTS, Suit.SPADES);

    public record DealtDeck(
            int playerCount,
            int deckCount,
            int cardsPerPlayer,
            List<Card> removedCards,
            String removedSummary,
            List<List<Card>> hands
    ) {}

    private Deck() {}

    public static List<Card> standard52() {
        List<Card> cards = new ArrayList<>(52);
        for (Suit suit : Suit.values()) {
            for (Rank rank : Rank.values()) {
                cards.add(new Card(suit, rank));
            }
        }
        return cards;
    }

    public static int deckCountForPlayers(int playerCount) {
        return playerCount <= 4 ? 1 : 2;
    }

    public static List<Card> buildDeck(GameType gameType, int playerCount, List<Card> removedOut) {
        int clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, playerCount));
        int deckCount = deckCountForPlayers(clamped);

        List<IndexedCard> pool = new ArrayList<>(deckCount * 52);
        for (int copy = 0; copy < deckCount; copy++) {
            for (Suit suit : REMOVAL_SUIT_ORDER) {
                for (Rank rank : Rank.values()) {
                    pool.add(new IndexedCard(new Card(suit, rank), copy));
                }
            }
        }

        int maxByCap = clamped * MAX_CARDS_PER_PLAYER;
        int rawCount = pool.size();
        int cardsPerPlayer = Math.min(MAX_CARDS_PER_PLAYER, rawCount / clamped);
        int targetSize = Math.min(maxByCap, cardsPerPlayer * clamped);
        int toRemove = rawCount - targetSize;

        List<Card> removed = new ArrayList<>(Math.max(0, toRemove));
        if (toRemove > 0) {
            List<IndexedCard> candidates = pool.stream()
                    .filter(ic -> !isProtectedCard(gameType, ic.card()))
                    .sorted(Comparator
                            .comparingInt((IndexedCard ic) -> removalTier(gameType, ic.card()))
                            .thenComparingInt(ic -> ic.card().rank().getValue())
                            .thenComparingInt(IndexedCard::deckCopy)
                            .thenComparingInt(ic -> REMOVAL_SUIT_ORDER.indexOf(ic.card().suit())))
                    .toList();

            List<IndexedCard> removeList = candidates.subList(0, Math.min(toRemove, candidates.size()));
            for (IndexedCard ic : removeList) {
                pool.remove(ic);
                removed.add(ic.card());
            }
        }

        if (removedOut != null) {
            removedOut.addAll(removed);
        }
        return pool.stream().map(IndexedCard::card).collect(Collectors.toCollection(ArrayList::new));
    }

    private static boolean isProtectedCard(GameType gameType, Card card) {
        if (gameType == GameType.BLACK_THREE) {
            return card.isBlackThree();
        }
        if (gameType == GameType.MINDI) {
            return card.isMindi();
        }
        return false;
    }

    private static int removalTier(GameType gameType, Card card) {
        if (gameType == GameType.BLACK_THREE) {
            // Preserve all point-bearing cards (5s, 10s, J, Q, K, A, 3S) so total stays exact (250 / 500)
            boolean isPoint = card.isBlackThree()
                    || card.rank() == Rank.FIVE
                    || card.rank().getValue() >= Rank.TEN.getValue();
            return isPoint ? 1 : 0;
        }
        return card.isMindi() ? 1 : 0;
    }

    public static String summarizeRemovedCards(List<Card> removedCards) {
        if (removedCards == null || removedCards.isEmpty()) {
            return "";
        }
        Map<String, Integer> counts = new LinkedHashMap<>();
        removedCards.stream()
                .sorted(Comparator.comparingInt((Card c) -> c.rank().getValue())
                        .thenComparingInt(c -> c.suit().getDisplayOrder()))
                .forEach(c -> counts.merge(c.rank().getLabel() + c.suit().getSymbol(), 1, Integer::sum));
        return counts.entrySet().stream()
                .map(e -> e.getValue() > 1 ? e.getValue() + "×" + e.getKey() : e.getKey())
                .collect(Collectors.joining(", "));
    }

    public static DealtDeck dealForPlayers(GameType gameType, int playerCount, Random random) {
        int clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, playerCount));
        int deckCount = deckCountForPlayers(clamped);
        List<Card> removed = new ArrayList<>();
        List<Card> deck = buildDeck(gameType, clamped, removed);
        Collections.shuffle(deck, random);

        int cardsPerPlayer = deck.size() / clamped;
        List<List<Card>> hands = new ArrayList<>(clamped);
        for (int i = 0; i < clamped; i++) {
            hands.add(new ArrayList<>(cardsPerPlayer));
        }
        for (int i = 0; i < deck.size(); i++) {
            hands.get(i % clamped).add(deck.get(i));
        }
        for (int i = 0; i < clamped; i++) {
            hands.set(i, new ArrayList<>(HandSorter.sort(hands.get(i), null)));
        }

        return new DealtDeck(
                clamped,
                deckCount,
                cardsPerPlayer,
                List.copyOf(removed),
                summarizeRemovedCards(removed),
                hands
        );
    }

    public static List<Card> shuffled() {
        return shuffled(DEFAULT_RANDOM);
    }

    public static List<Card> shuffled(Random random) {
        List<Card> cards = standard52();
        Collections.shuffle(cards, random);
        return cards;
    }

    public static List<List<Card>> dealFourHands(Random random) {
        List<Card> deck = shuffled(random);
        List<List<Card>> hands = new ArrayList<>(4);
        for (int i = 0; i < 4; i++) {
            hands.add(new ArrayList<>(13));
        }
        for (int i = 0; i < deck.size(); i++) {
            hands.get(i % 4).add(deck.get(i));
        }
        for (int i = 0; i < 4; i++) {
            hands.set(i, new ArrayList<>(HandSorter.sort(hands.get(i), null)));
        }
        return hands;
    }

    private record IndexedCard(Card card, int deckCopy) {}
}
