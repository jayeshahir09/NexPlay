package com.cardarena.games.blackthree;

import com.cardarena.cards.Card;
import com.cardarena.cards.Deck;
import com.cardarena.cards.HandSorter;
import com.cardarena.cards.Rank;
import com.cardarena.cards.Suit;
import com.cardarena.cards.TrickEvaluator;
import com.cardarena.common.api.ApiException;
import com.cardarena.games.common.GameActionRequest;
import com.cardarena.games.common.GameEngine;
import com.cardarena.games.common.GamePhase;
import com.cardarena.games.common.GameResult;
import com.cardarena.games.common.GameType;
import com.cardarena.games.common.GameVariant;
import com.cardarena.games.common.PlayerGameView;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * Authoritative 4-to-8 player Black Three (Kali Teeli / 3 of Spades) engine.
 * - 4 players (1 deck, 52 cards): 250-point deck (min bid 150, 1 partner).
 * - 5–8 players (2 decks, reduced to <= 16 cards/player while preserving 3♠ & all point cards):
 *   500-point deck (min bid 300; 1 partner for 5P, 2 partners for 6–7P, 3 partners for 8P).
 */
public class BlackThreeGameEngine implements GameEngine {

    public static final int MIN_BID = 150;
    public static final int MAX_BID = 250;
    public static final int BID_STEP = 5;
    private static final int MAX_LOG = 24;

    private final int playerCount;
    private final int deckCount;
    private final int totalTricks;
    private final int removedCardsCount;
    private final String removedCardsSummary;
    private final int minBid;
    private final int maxBid;
    private final int requiredPartnerCount;
    private final int dealerSeat;
    private final List<List<Card>> hands;
    private final Set<Card> activeDeckCards;
    private final int[] tricksWon;
    private final int[] capturedPoints;
    private final Map<Integer, String> bidHistory = new LinkedHashMap<>();
    private final boolean[] passed;
    private final List<TrickEvaluator.TrickPlay> currentTrick;
    private final Deque<String> eventLog = new ArrayDeque<>();

    private GamePhase phase = GamePhase.BIDDING;
    private int currentTurnSeat;
    private int currentHighestBid = 0;
    private Integer highestBidderSeat;
    private Suit trumpSuit;
    private final List<Card> calledPartnerCards = new ArrayList<>();
    private final boolean[] partnerSlotRevealed;
    private final List<Integer> revealedPartnerSeats = new ArrayList<>();
    private int trickNumber = 1;
    private Suit leadSuit;
    private List<PlayerGameView.TrickCardView> lastTrick = List.of();
    private Integer lastTrickWinnerSeat;
    private GameResult result;

    public BlackThreeGameEngine(int dealerSeat, Random random) {
        this(dealerSeat, 4, random);
    }

    public BlackThreeGameEngine(int dealerSeat, int playerCount, Random random) {
        this.playerCount = Math.max(Deck.MIN_PLAYERS, Math.min(Deck.MAX_PLAYERS, playerCount));
        Deck.DealtDeck dealt = Deck.dealForPlayers(GameType.BLACK_THREE, this.playerCount, random);
        this.deckCount = dealt.deckCount();
        this.totalTricks = dealt.cardsPerPlayer();
        this.removedCardsCount = dealt.removedCards().size();
        this.removedCardsSummary = dealt.removedSummary();
        this.minBid = this.deckCount == 1 ? MIN_BID : 300;
        this.maxBid = this.deckCount == 1 ? MAX_BID : 500;
        this.requiredPartnerCount = Math.max(1, (this.playerCount / 2) - 1);
        this.partnerSlotRevealed = new boolean[this.requiredPartnerCount];
        this.dealerSeat = Math.floorMod(dealerSeat, this.playerCount);
        this.hands = dealt.hands();
        this.activeDeckCards = new HashSet<>();
        for (List<Card> h : this.hands) {
            this.activeDeckCards.addAll(h);
        }
        this.tricksWon = new int[this.playerCount];
        this.capturedPoints = new int[this.playerCount];
        this.passed = new boolean[this.playerCount];
        this.currentTrick = new ArrayList<>(this.playerCount);
        this.currentTurnSeat = (this.dealerSeat + 1) % this.playerCount;

        if (this.removedCardsCount > 0) {
            addLog(this.playerCount + "P deck reduced to " + this.totalTricks + " cards each ("
                    + this.removedCardsCount + " small removed, 3♠ kept: " + this.removedCardsSummary + ").");
        }
        addLog("Black Three (" + this.playerCount + "P, " + this.maxBid + " pts) bidding started (min "
                + this.minBid + ", max " + this.maxBid + "). Seat " + (this.currentTurnSeat + 1) + " acts first.");
    }

    public static int cardPoints(Card card) {
        if (card.isBlackThree()) {
            return 30;
        }
        return switch (card.rank()) {
            case ACE, KING, QUEEN, JACK, TEN -> 10;
            case FIVE -> 5;
            default -> 0;
        };
    }

    @Override
    public GameType getGameType() { return GameType.BLACK_THREE; }

    @Override
    public GameVariant getVariant() { return GameVariant.STANDARD_250; }

    @Override
    public GamePhase getPhase() { return phase; }

    @Override
    public int getCurrentTurnSeat() { return currentTurnSeat; }

    @Override
    public boolean isCompleted() { return phase == GamePhase.COMPLETED; }

    @Override
    public synchronized void applyAction(int seatIndex, GameActionRequest action) {
        if (phase == GamePhase.COMPLETED) {
            throw ApiException.conflict("GAME_COMPLETED", "This match has already ended.");
        }
        if (seatIndex != currentTurnSeat) {
            throw ApiException.conflict("NOT_YOUR_TURN", "Wait for your turn to act.");
        }
        if (action == null || action.type() == null) {
            throw ApiException.badRequest("INVALID_ACTION", "Action type is required.");
        }

        switch (action.type()) {
            case PLACE_BID -> handleBid(seatIndex, action.bidAmount());
            case PASS_BID -> handlePass(seatIndex);
            case SELECT_TRUMP_AND_PARTNER -> handleSelectTrumpAndPartner(
                    seatIndex,
                    action.suit(),
                    action.partnerCardCode(),
                    action.partnerCardCodes()
            );
            case PLAY_CARD -> handlePlayCard(seatIndex, action.cardCode());
            default -> throw ApiException.badRequest("UNSUPPORTED_ACTION", "Action not valid in Black Three: " + action.type());
        }
    }

    private void handleBid(int seatIndex, Integer amount) {
        if (phase != GamePhase.BIDDING) {
            throw ApiException.conflict("INVALID_PHASE", "Bidding is closed.");
        }
        if (passed[seatIndex]) {
            throw ApiException.conflict("ALREADY_PASSED", "You have already passed this bidding round.");
        }
        int minNext = currentHighestBid == 0 ? minBid : currentHighestBid + BID_STEP;
        if (amount == null || amount < minNext || amount > maxBid || amount % BID_STEP != 0) {
            throw ApiException.badRequest(
                    "INVALID_BID",
                    "Bid must be a multiple of " + BID_STEP + " between " + minNext + " and " + maxBid + "."
            );
        }
        currentHighestBid = amount;
        highestBidderSeat = seatIndex;
        bidHistory.put(seatIndex, String.valueOf(amount));
        addLog("Seat " + (seatIndex + 1) + " bid " + amount + ".");

        if (amount == maxBid) {
            enterPartnerSelection(seatIndex);
            return;
        }
        advanceBiddingTurn();
    }

    private void handlePass(int seatIndex) {
        if (phase != GamePhase.BIDDING) {
            throw ApiException.conflict("INVALID_PHASE", "Bidding is closed.");
        }
        passed[seatIndex] = true;
        bidHistory.put(seatIndex, "PASS");
        addLog("Seat " + (seatIndex + 1) + " passed.");
        advanceBiddingTurn();
    }

    private void advanceBiddingTurn() {
        int activeCount = 0;
        int lastActiveSeat = -1;
        for (int s = 0; s < playerCount; s++) {
            if (!passed[s]) {
                activeCount++;
                lastActiveSeat = s;
            }
        }
        if (activeCount == 0) {
            currentHighestBid = minBid;
            highestBidderSeat = dealerSeat;
            addLog("All players passed. Seat " + (dealerSeat + 1) + " takes the forced minimum bid of " + minBid + ".");
            enterPartnerSelection(dealerSeat);
            return;
        }
        if (activeCount == 1 && highestBidderSeat != null && highestBidderSeat == lastActiveSeat) {
            enterPartnerSelection(highestBidderSeat);
            return;
        }
        for (int step = 1; step <= playerCount; step++) {
            int next = (currentTurnSeat + step) % playerCount;
            if (!passed[next]) {
                currentTurnSeat = next;
                return;
            }
        }
    }

    private void enterPartnerSelection(int winnerSeat) {
        phase = GamePhase.CALLING_PARTNER;
        currentTurnSeat = winnerSeat;
        addLog("Seat " + (winnerSeat + 1) + " won the bid at " + currentHighestBid
                + "! Choosing hukum (trump) and " + requiredPartnerCount
                + " partner card" + (requiredPartnerCount > 1 ? "s" : "") + ".");
    }

    private void handleSelectTrumpAndPartner(
            int seatIndex,
            String suitCode,
            String partnerCardCode,
            List<String> partnerCardCodes
    ) {
        if (phase != GamePhase.CALLING_PARTNER) {
            throw ApiException.conflict("INVALID_PHASE", "Not in trump and partner selection phase.");
        }
        if (suitCode == null) {
            throw ApiException.badRequest("MISSING_SELECTION", "Trump suit is required.");
        }

        List<String> requestedCodes = new ArrayList<>();
        if (partnerCardCodes != null && !partnerCardCodes.isEmpty()) {
            requestedCodes.addAll(partnerCardCodes);
        } else if (partnerCardCode != null && !partnerCardCode.isBlank()) {
            requestedCodes.add(partnerCardCode);
        }

        if (requestedCodes.size() != requiredPartnerCount) {
            throw ApiException.badRequest(
                    "INVALID_PARTNER_COUNT",
                    "Select exactly " + requiredPartnerCount + " partner card" + (requiredPartnerCount > 1 ? "s" : "") + "."
            );
        }

        Suit chosenTrump;
        List<Card> parsedPartners = new ArrayList<>(requiredPartnerCount);
        Set<Card> uniqueCheck = new LinkedHashSet<>();
        try {
            chosenTrump = Suit.fromCode(suitCode);
            for (String code : requestedCodes) {
                Card c = Card.fromCode(code);
                if (!uniqueCheck.add(c)) {
                    throw ApiException.badRequest("DUPLICATE_PARTNER_CARD", "Pick distinct partner cards.");
                }
                parsedPartners.add(c);
            }
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("INVALID_SELECTION", ex.getMessage());
        }

        for (Card pc : parsedPartners) {
            if (!activeDeckCards.contains(pc)) {
                throw ApiException.badRequest(
                        "CARD_NOT_IN_DECK",
                        pc.rank().getLabel() + pc.suit().getSymbol() + " was removed from this reduced deck."
                );
            }
            if (hands.get(seatIndex).contains(pc)) {
                throw ApiException.badRequest(
                        "INVALID_PARTNER_CARD",
                        "You cannot call " + pc.rank().getLabel() + pc.suit().getSymbol() + " because it is in your own hand."
                );
            }
        }

        this.trumpSuit = chosenTrump;
        this.calledPartnerCards.clear();
        this.calledPartnerCards.addAll(parsedPartners);
        for (int i = 0; i < partnerSlotRevealed.length; i++) {
            partnerSlotRevealed[i] = false;
        }
        this.revealedPartnerSeats.clear();
        this.phase = GamePhase.PLAYING;
        this.currentTurnSeat = seatIndex;

        String partnerText = parsedPartners.stream()
                .map(c -> c.rank().getLabel() + c.suit().getSymbol())
                .reduce((a, b) -> a + ", " + b)
                .orElse("");
        addLog("HUKUM is " + chosenTrump.name() + " " + chosenTrump.getSymbol()
                + ". Partner card" + (parsedPartners.size() > 1 ? "s" : "") + ": " + partnerText
                + ". Seat " + (seatIndex + 1) + " leads Trick 1!");
    }

    private void handlePlayCard(int seatIndex, String cardCode) {
        if (phase != GamePhase.PLAYING) {
            throw ApiException.conflict("INVALID_PHASE", "Cannot play cards yet.");
        }
        Card card;
        try {
            card = Card.fromCode(cardCode);
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("INVALID_CARD", "Invalid card code: " + cardCode);
        }
        List<Card> hand = hands.get(seatIndex);
        if (!hand.contains(card)) {
            throw ApiException.badRequest("CARD_NOT_IN_HAND", "You do not hold " + card.code() + ".");
        }
        List<Card> legal = TrickEvaluator.legalCards(hand, leadSuit);
        if (!legal.contains(card)) {
            throw ApiException.badRequest("MUST_FOLLOW_SUIT", "You must follow the led suit (" + leadSuit.getSymbol() + ").");
        }

        // Remove only one instance of card (supports 2-deck games)
        hand.remove(card);
        if (currentTrick.isEmpty()) {
            leadSuit = card.suit();
        }
        currentTrick.add(new TrickEvaluator.TrickPlay(seatIndex, card));
        addLog("Seat " + (seatIndex + 1) + " played " + card.rank().getLabel() + card.suit().getSymbol() + ".");

        for (int i = 0; i < calledPartnerCards.size(); i++) {
            if (!partnerSlotRevealed[i]
                    && card.equals(calledPartnerCards.get(i))
                    && (highestBidderSeat == null || seatIndex != highestBidderSeat)) {
                partnerSlotRevealed[i] = true;
                if (!revealedPartnerSeats.contains(seatIndex)) {
                    revealedPartnerSeats.add(seatIndex);
                }
                addLog("Partner revealed! Seat " + (seatIndex + 1) + " played "
                        + card.rank().getLabel() + card.suit().getSymbol() + "!");
                break;
            }
        }

        if (currentTrick.size() == playerCount) {
            resolveTrick();
        } else {
            currentTurnSeat = (currentTurnSeat + 1) % playerCount;
        }
    }

    private void resolveTrick() {
        int winnerSeat = TrickEvaluator.determineWinnerSeat(currentTrick, trumpSuit);
        int points = currentTrick.stream().mapToInt(p -> cardPoints(p.card())).sum();

        tricksWon[winnerSeat]++;
        capturedPoints[winnerSeat] += points;

        lastTrick = currentTrick.stream()
                .map(p -> new PlayerGameView.TrickCardView(p.seatIndex(), p.card().code()))
                .toList();
        lastTrickWinnerSeat = winnerSeat;
        currentTrick.clear();
        leadSuit = null;

        addLog("Trick " + trickNumber + " won by Seat " + (winnerSeat + 1)
                + (points > 0 ? " (+" + points + " pts)" : "") + ".");

        if (trickNumber >= totalTricks) {
            finishGame();
        } else {
            trickNumber++;
            currentTurnSeat = winnerSeat;
        }
    }

    private void finishGame() {
        phase = GamePhase.COMPLETED;
        Set<Integer> bidderTeam = new LinkedHashSet<>();
        if (highestBidderSeat != null) {
            bidderTeam.add(highestBidderSeat);
        }
        bidderTeam.addAll(revealedPartnerSeats);

        int bidderTeamPts = 0;
        for (int s : bidderTeam) {
            bidderTeamPts += capturedPoints[s];
        }
        int totalCaptured = 0;
        for (int p : capturedPoints) {
            totalCaptured += p;
        }
        int defenderPts = Math.max(0, totalCaptured - bidderTeamPts);
        boolean bidderWon = bidderTeamPts >= currentHighestBid;

        String winningSide = bidderWon ? "BIDDERS" : "DEFENDERS";
        String summary = bidderWon
                ? "Bidders made " + bidderTeamPts + "/" + currentHighestBid + " pts — Bidders win!"
                : "Bidders fell short (" + bidderTeamPts + "/" + currentHighestBid + " pts) — Defenders win!";
        addLog("Match over! " + summary);

        List<GameResult.SeatResult> seatResults = new ArrayList<>(playerCount);
        for (int s = 0; s < playerCount; s++) {
            boolean isBidderTeam = bidderTeam.contains(s);
            boolean won = bidderWon == isBidderTeam;
            int teamPoints = isBidderTeam ? bidderTeamPts : defenderPts;
            seatResults.add(new GameResult.SeatResult(
                    s,
                    isBidderTeam ? "BIDDERS" : "DEFENDERS",
                    won ? Math.max(teamPoints, currentHighestBid) : -currentHighestBid,
                    0,
                    tricksWon[s],
                    won,
                    false
            ));
        }
        this.result = new GameResult(winningSide, summary, totalTricks, false, seatResults);
    }

    @Override
    public synchronized GameActionRequest chooseBotAction(int seatIndex) {
        if (phase == GamePhase.BIDDING) {
            int strength = estimateHandStrength(hands.get(seatIndex));
            int targetBid;
            if (deckCount == 1) {
                targetBid = strength >= 85 ? 190 : strength >= 65 ? 175 : strength >= 45 ? 160 : 0;
            } else {
                targetBid = strength >= 110 ? 370 : strength >= 80 ? 340 : strength >= 55 ? 315 : 0;
            }
            int minNext = currentHighestBid == 0 ? minBid : currentHighestBid + BID_STEP;
            if (targetBid >= minNext && targetBid <= maxBid) {
                return new GameActionRequest(GameActionRequest.ActionType.PLACE_BID, null, null, minNext, null);
            }
            return new GameActionRequest(GameActionRequest.ActionType.PASS_BID, null, null, null, null);
        }

        if (phase == GamePhase.CALLING_PARTNER) {
            Suit strongestSuit = hands.get(seatIndex).stream()
                    .collect(java.util.stream.Collectors.groupingBy(Card::suit, java.util.stream.Collectors.counting()))
                    .entrySet().stream()
                    .max(java.util.Map.Entry.comparingByValue())
                    .map(java.util.Map.Entry::getKey)
                    .orElse(Suit.SPADES);

            List<Card> candidates = List.of(
                    new Card(Suit.SPADES, Rank.THREE),
                    new Card(Suit.SPADES, Rank.ACE),
                    new Card(Suit.HEARTS, Rank.ACE),
                    new Card(Suit.DIAMONDS, Rank.ACE),
                    new Card(Suit.CLUBS, Rank.ACE),
                    new Card(strongestSuit, Rank.KING),
                    new Card(Suit.SPADES, Rank.KING),
                    new Card(Suit.HEARTS, Rank.KING),
                    new Card(Suit.DIAMONDS, Rank.KING),
                    new Card(Suit.CLUBS, Rank.KING),
                    new Card(strongestSuit, Rank.QUEEN)
            );
            List<String> picked = new ArrayList<>(requiredPartnerCount);
            Set<Card> handSet = new HashSet<>(hands.get(seatIndex));
            Set<Card> pickedSet = new LinkedHashSet<>();

            for (Card c : candidates) {
                if (picked.size() >= requiredPartnerCount) break;
                if (activeDeckCards.contains(c) && !handSet.contains(c) && pickedSet.add(c)) {
                    picked.add(c.code());
                }
            }
            if (picked.size() < requiredPartnerCount) {
                for (Card c : activeDeckCards) {
                    if (picked.size() >= requiredPartnerCount) break;
                    if (!handSet.contains(c) && pickedSet.add(c)) {
                        picked.add(c.code());
                    }
                }
            }
            return new GameActionRequest(
                    GameActionRequest.ActionType.SELECT_TRUMP_AND_PARTNER,
                    null,
                    strongestSuit.getCode(),
                    null,
                    picked.getFirst(),
                    picked
            );
        }

        List<Card> legal = TrickEvaluator.legalCards(hands.get(seatIndex), leadSuit);
        Card chosen;
        if (currentTrick.isEmpty()) {
            chosen = legal.stream()
                    .filter(c -> !c.isBlackThree())
                    .max(Comparator.comparingInt(c -> c.rank().getValue()))
                    .orElse(legal.getFirst());
        } else {
            int trickPts = currentTrick.stream().mapToInt(p -> cardPoints(p.card())).sum();
            List<Card> winning = legal.stream()
                    .filter(c -> {
                        List<TrickEvaluator.TrickPlay> sim = new ArrayList<>(currentTrick);
                        sim.add(new TrickEvaluator.TrickPlay(seatIndex, c));
                        return TrickEvaluator.determineWinnerSeat(sim, trumpSuit) == seatIndex;
                    })
                    .sorted(Comparator.comparingInt(c -> c.rank().getValue()))
                    .toList();

            if (!winning.isEmpty() && (trickPts >= 10 || currentTrick.size() == playerCount - 1)) {
                chosen = winning.getFirst();
            } else {
                chosen = legal.stream()
                        .min(Comparator.comparingInt(c -> cardPoints(c) * 10 + c.rank().getValue()))
                        .orElse(legal.getFirst());
            }
        }
        return new GameActionRequest(GameActionRequest.ActionType.PLAY_CARD, chosen.code(), null, null, null);
    }

    private int estimateHandStrength(List<Card> hand) {
        int score = 0;
        for (Card c : hand) {
            if (c.isBlackThree()) score += 20;
            else if (c.rank() == Rank.ACE) score += 16;
            else if (c.rank() == Rank.KING) score += 11;
            else if (c.rank() == Rank.QUEEN) score += 7;
            else if (c.rank() == Rank.JACK) score += 4;
        }
        return score;
    }

    @Override
    public synchronized PlayerGameView viewForSeat(int seatIndex) {
        List<Card> sortedHand = HandSorter.sort(hands.get(seatIndex), trumpSuit);
        List<String> handCodes = sortedHand.stream().map(Card::code).toList();
        List<String> legalCodes = (phase == GamePhase.PLAYING && seatIndex == currentTurnSeat)
                ? TrickEvaluator.legalCards(sortedHand, leadSuit).stream().map(Card::code).toList()
                : List.of();

        int[] counts = new int[playerCount];
        List<List<String>> emptyPerSeat = new ArrayList<>(playerCount);
        int totalCaptured = 0;
        for (int i = 0; i < playerCount; i++) {
            counts[i] = hands.get(i).size();
            emptyPerSeat.add(List.of());
            totalCaptured += capturedPoints[i];
        }

        List<PlayerGameView.TrickCardView> trickViews = currentTrick.stream()
                .map(p -> new PlayerGameView.TrickCardView(p.seatIndex(), p.card().code()))
                .toList();

        // Before Bheru (partner) is revealed, EVERY player's points stay strictly individual!
        // Team points combine only AFTER at least one partner (Bheru) is revealed.
        boolean teamsCombined = highestBidderSeat != null && !revealedPartnerSeats.isEmpty();
        int bidderTeamPts = 0;
        int defenderPts = 0;
        if (teamsCombined) {
            Set<Integer> bidderTeam = new LinkedHashSet<>();
            bidderTeam.add(highestBidderSeat);
            bidderTeam.addAll(revealedPartnerSeats);
            for (int s : bidderTeam) {
                bidderTeamPts += capturedPoints[s];
            }
            defenderPts = Math.max(0, totalCaptured - bidderTeamPts);
        }

        List<String> partnerCodes = calledPartnerCards.stream().map(Card::code).toList();
        String firstPartnerCode = partnerCodes.isEmpty() ? null : partnerCodes.getFirst();
        Integer firstPartnerSeat = revealedPartnerSeats.isEmpty() ? null : revealedPartnerSeats.getFirst();

        PlayerGameView.BlackThreeMeta meta = new PlayerGameView.BlackThreeMeta(
                minBid,
                maxBid,
                currentHighestBid,
                highestBidderSeat,
                Map.copyOf(bidHistory),
                currentHighestBid == 0 ? minBid : Math.min(maxBid, currentHighestBid + BID_STEP),
                requiredPartnerCount,
                firstPartnerCode,
                List.copyOf(partnerCodes),
                firstPartnerSeat,
                List.copyOf(revealedPartnerSeats),
                capturedPoints.clone(),
                teamsCombined,
                bidderTeamPts,
                defenderPts
        );

        return new PlayerGameView(
                GameType.BLACK_THREE,
                GameVariant.STANDARD_250,
                phase,
                playerCount,
                totalTricks,
                0,
                deckCount,
                removedCardsCount,
                removedCardsSummary,
                false,
                seatIndex,
                dealerSeat,
                currentTurnSeat,
                trickNumber,
                trumpSuit != null ? trumpSuit.getCode() : null,
                trumpSuit != null,
                leadSuit != null ? leadSuit.getCode() : null,
                null,
                15,
                handCodes,
                legalCodes,
                trickViews,
                lastTrick,
                lastTrickWinnerSeat,
                counts,
                tricksWon.clone(),
                new int[playerCount],
                emptyPerSeat,
                new int[]{0, 0},
                new int[]{0, 0},
                List.of(List.of(), List.of()),
                meta,
                List.copyOf(eventLog),
                result
        );
    }

    @Override
    public synchronized GameResult getResult() {
        return result;
    }

    private void addLog(String message) {
        eventLog.addLast(message);
        while (eventLog.size() > MAX_LOG) {
            eventLog.pollFirst();
        }
    }
}
