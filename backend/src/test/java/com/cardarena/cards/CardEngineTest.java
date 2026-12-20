package com.cardarena.cards;

import com.cardarena.games.blackthree.BlackThreeGameEngine;
import com.cardarena.games.common.GameType;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class CardEngineTest {

    @Test
    void standardDeckHas52UniqueCards() {
        List<Card> deck = Deck.standard52();
        assertThat(deck).hasSize(52);
        Set<String> codes = new HashSet<>();
        deck.forEach(c -> codes.add(c.code()));
        assertThat(codes).hasSize(52);
    }

    @Test
    void dealForFiveToEightPlayersCapsAtSixteenAndPreservesSpecialCards() {
        for (int players = 4; players <= 8; players++) {
            List<Card> removedMindi = new ArrayList<>();
            List<Card> mindiDeck = Deck.buildDeck(GameType.MINDI, players, removedMindi);
            assertThat(mindiDeck.size() % players).isZero();
            assertThat(mindiDeck.size() / players).isLessThanOrEqualTo(Deck.MAX_CARDS_PER_PLAYER);
            long expectedMindis = players <= 4 ? 4 : 8;
            assertThat(mindiDeck.stream().filter(Card::isMindi).count()).isEqualTo(expectedMindis);

            List<Card> removedB3 = new ArrayList<>();
            List<Card> b3Deck = Deck.buildDeck(GameType.BLACK_THREE, players, removedB3);
            assertThat(b3Deck.size() % players).isZero();
            assertThat(b3Deck.size() / players).isLessThanOrEqualTo(Deck.MAX_CARDS_PER_PLAYER);
            long expectedBlackThrees = players <= 4 ? 1 : 2;
            assertThat(b3Deck.stream().filter(Card::isBlackThree).count()).isEqualTo(expectedBlackThrees);
            assertThat(removedB3.stream().filter(Card::isBlackThree).count()).isZero();
            int totalPoints = b3Deck.stream().mapToInt(BlackThreeGameEngine::cardPoints).sum();
            assertThat(totalPoints).isEqualTo(players <= 4 ? 250 : 500);
        }
    }

    @Test
    void dealFourHandsProducesFourUniqueHandsOf13() {
        List<List<Card>> hands = Deck.dealFourHands(new Random(42L));
        assertThat(hands).hasSize(4);
        Set<Card> seen = new HashSet<>();
        for (List<Card> hand : hands) {
            assertThat(hand).hasSize(13);
            seen.addAll(hand);
        }
        assertThat(seen).hasSize(52);
    }

    @Test
    void handSorterPromotesTrumpAndOrdersRanksDescending() {
        List<Card> unsorted = List.of(
                Card.fromCode("S2"),
                Card.fromCode("DA"),
                Card.fromCode("H10"),
                Card.fromCode("D3"),
                Card.fromCode("SA")
        );
        List<Card> sorted = HandSorter.sort(unsorted, Suit.DIAMONDS);
        assertThat(sorted).extracting(Card::code)
                .containsExactly("DA", "D3", "SA", "S2", "H10");
    }

    @Test
    void trickEvaluatorRespectsTrumpOverHigherLedSuit() {
        List<TrickEvaluator.TrickPlay> plays = List.of(
                new TrickEvaluator.TrickPlay(0, Card.fromCode("HA")),
                new TrickEvaluator.TrickPlay(1, Card.fromCode("S2")),
                new TrickEvaluator.TrickPlay(2, Card.fromCode("HK")),
                new TrickEvaluator.TrickPlay(3, Card.fromCode("C10"))
        );
        assertThat(TrickEvaluator.determineWinnerSeat(plays, Suit.SPADES)).isEqualTo(1);
        assertThat(TrickEvaluator.determineWinnerSeat(plays, null)).isEqualTo(0);
    }

    @Test
    void trickEvaluatorLetsLaterCardWinOnIdenticalRankTie() {
        List<TrickEvaluator.TrickPlay> leadTie = List.of(
                new TrickEvaluator.TrickPlay(0, Card.fromCode("HA")),
                new TrickEvaluator.TrickPlay(1, Card.fromCode("H9")),
                new TrickEvaluator.TrickPlay(2, Card.fromCode("HA")),
                new TrickEvaluator.TrickPlay(3, Card.fromCode("HK"))
        );
        assertThat(TrickEvaluator.determineWinnerSeat(leadTie, null)).isEqualTo(2);

        List<TrickEvaluator.TrickPlay> trumpTie = List.of(
                new TrickEvaluator.TrickPlay(0, Card.fromCode("HA")),
                new TrickEvaluator.TrickPlay(1, Card.fromCode("S7")),
                new TrickEvaluator.TrickPlay(2, Card.fromCode("S5")),
                new TrickEvaluator.TrickPlay(3, Card.fromCode("S7"))
        );
        assertThat(TrickEvaluator.determineWinnerSeat(trumpTie, Suit.SPADES)).isEqualTo(3);

        List<TrickEvaluator.TrickPlay> offSuitDuplicate = List.of(
                new TrickEvaluator.TrickPlay(0, Card.fromCode("HA")),
                new TrickEvaluator.TrickPlay(1, Card.fromCode("C9")),
                new TrickEvaluator.TrickPlay(2, Card.fromCode("C9")),
                new TrickEvaluator.TrickPlay(3, Card.fromCode("H2"))
        );
        assertThat(TrickEvaluator.determineWinnerSeat(offSuitDuplicate, null)).isEqualTo(0);
    }
}
