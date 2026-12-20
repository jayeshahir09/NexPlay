package com.cardarena.games.mindi;

import com.cardarena.cards.Card;
import com.cardarena.cards.Deck;
import com.cardarena.cards.HandSorter;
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
import java.util.List;
import java.util.Random;

/**
 * Authoritative 4-to-8 player Mindi (Dehla Pakad) engine.
 * - Even player counts (4, 6, 8): 2 alternating teams (Team A = even seats, Team B = odd seats).
 * - Odd player counts (5, 7): Free-for-all solo mode (most Mindis wins, tie broken by tricks).
 * - 5–8 players use 2 decks (104 cards) automatically reduced to <= 16 cards per player
 *   by removing the smallest cards first (while preserving all 10s / Mindis).
 */
public class MindiGameEngine implements GameEngine {

    private static final int MAX_LOG = 24;

    private final GameVariant variant;
    private final int playerCount;
    private final int deckCount;
    private final int totalTricks;
    private final int totalMindis;
    private final int removedCardsCount;
    private final String removedCardsSummary;
    private final boolean teamMode;
    private final int dealerSeat;
    private final int trumpChooserSeat;
    private final List<List<Card>> hands;
    private final int[] tricksWon;
    private final int[] mindisBySeat;
    private final List<List<String>> capturedMindisBySeat;
    private final int[] teamMindis = new int[2];
    private final int[] teamTricks = new int[2];
    private final List<List<String>> teamCapturedMindis = List.of(new ArrayList<>(), new ArrayList<>());
    private final List<TrickEvaluator.TrickPlay> currentTrick;
    private final Deque<String> eventLog = new ArrayDeque<>();

    private GamePhase phase;
    private int currentTurnSeat;
    private int trickNumber = 1;
    private Suit trumpSuit;
    private boolean trumpRevealed;
    private Suit leadSuit;
    private List<PlayerGameView.TrickCardView> lastTrick = List.of();
    private Integer lastTrickWinnerSeat;
    private GameResult result;

    public MindiGameEngine(GameVariant variant, int dealerSeat, Random random) {
        this(variant, dealerSeat, 4, random);
    }

    public MindiGameEngine(GameVariant variant, int dealerSeat, int playerCount, Random random) {
        if (variant != GameVariant.CUT_TRUMP && variant != GameVariant.HIDE_TRUMP) {
            this.variant = GameVariant.CUT_TRUMP;
        } else {
            this.variant = variant;
        }
        this.playerCount = Math.max(Deck.MIN_PLAYERS, Math.min(Deck.MAX_PLAYERS, playerCount));
        Deck.DealtDeck dealt = Deck.dealForPlayers(GameType.MINDI, this.playerCount, random);
        this.deckCount = dealt.deckCount();
        this.totalTricks = dealt.cardsPerPlayer();
        this.totalMindis = this.deckCount * 4;
        this.removedCardsCount = dealt.removedCards().size();
        this.removedCardsSummary = dealt.removedSummary();
        this.teamMode = (this.playerCount % 2 == 0);
        this.hands = dealt.hands();

        this.dealerSeat = Math.floorMod(dealerSeat, this.playerCount);
        this.trumpChooserSeat = (this.dealerSeat + 1) % this.playerCount;
        this.currentTurnSeat = this.trumpChooserSeat;
        this.tricksWon = new int[this.playerCount];
        this.mindisBySeat = new int[this.playerCount];
        this.capturedMindisBySeat = new ArrayList<>(this.playerCount);
        for (int i = 0; i < this.playerCount; i++) {
            this.capturedMindisBySeat.add(new ArrayList<>());
        }
        this.currentTrick = new ArrayList<>(this.playerCount);
        this.trumpSuit = null;
        this.trumpRevealed = false;

        if (this.removedCardsCount > 0) {
            addLog(this.playerCount + "P deck reduced to " + this.totalTricks + " cards each ("
                    + this.removedCardsCount + " small removed: " + this.removedCardsSummary + ").");
        }
        if (this.variant == GameVariant.HIDE_TRUMP) {
            this.phase = GamePhase.SELECTING_TRUMP;
            addLog("Waiting for Seat " + (this.currentTurnSeat + 1) + " to select hidden hukum (trump).");
        } else {
            this.phase = GamePhase.PLAYING;
            addLog("Mindi (Cut Trump, " + this.playerCount + "P" + (this.teamMode ? " Teams" : " Solo")
                    + ") started. Seat " + (this.currentTurnSeat + 1) + " leads Trick 1.");
        }
    }

    @Override
    public GameType getGameType() { return GameType.MINDI; }

    @Override
    public GameVariant getVariant() { return variant; }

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
            case SELECT_HIDE_TRUMP -> handleSelectHideTrump(seatIndex, action.suit());
            case PLAY_CARD -> handlePlayCard(seatIndex, action.cardCode());
            default -> throw ApiException.badRequest("UNSUPPORTED_ACTION", "Action not valid in Mindi: " + action.type());
        }
    }

    private void handleSelectHideTrump(int seatIndex, String suitCode) {
        if (phase != GamePhase.SELECTING_TRUMP) {
            throw ApiException.conflict("INVALID_PHASE", "Trump selection is only allowed before Trick 1.");
        }
        if (suitCode == null || suitCode.isBlank()) {
            throw ApiException.badRequest("SUIT_REQUIRED", "Select a suit for hidden trump.");
        }
        Suit chosen;
        try {
            chosen = Suit.fromCode(suitCode);
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("INVALID_SUIT", "Unknown suit: " + suitCode);
        }
        this.trumpSuit = chosen;
        this.trumpRevealed = false;
        this.phase = GamePhase.PLAYING;
        addLog("Seat " + (seatIndex + 1) + " locked in the hidden hukum. Lead Trick 1!");
    }

    private void handlePlayCard(int seatIndex, String cardCode) {
        if (phase != GamePhase.PLAYING) {
            throw ApiException.conflict("INVALID_PHASE", "Select the hidden trump before playing cards.");
        }
        if (cardCode == null || cardCode.isBlank()) {
            throw ApiException.badRequest("CARD_REQUIRED", "Card code is required.");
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
        } else if (card.suit() != leadSuit && !trumpRevealed) {
            if (variant == GameVariant.CUT_TRUMP) {
                trumpSuit = card.suit();
                trumpRevealed = true;
                addLog("Seat " + (seatIndex + 1) + " cut with " + card.suit().getSymbol()
                        + " — HUKUM is now " + trumpSuit.name() + " " + trumpSuit.getSymbol() + "!");
            } else if (variant == GameVariant.HIDE_TRUMP && trumpSuit != null) {
                trumpRevealed = true;
                addLog("Hidden HUKUM revealed: " + trumpSuit.name() + " " + trumpSuit.getSymbol() + "!");
            }
        }

        currentTrick.add(new TrickEvaluator.TrickPlay(seatIndex, card));
        addLog("Seat " + (seatIndex + 1) + " played " + card.rank().getLabel() + card.suit().getSymbol() + ".");

        if (currentTrick.size() == playerCount) {
            resolveTrick();
        } else {
            currentTurnSeat = (currentTurnSeat + 1) % playerCount;
        }
    }

    private void resolveTrick() {
        Suit activeTrump = trumpRevealed ? trumpSuit : null;
        int winnerSeat = TrickEvaluator.determineWinnerSeat(currentTrick, activeTrump);
        int winnerTeam = teamOf(winnerSeat);

        List<String> mindiCodesInTrick = currentTrick.stream()
                .map(TrickEvaluator.TrickPlay::card)
                .filter(Card::isMindi)
                .map(Card::code)
                .toList();
        int mindisInTrick = mindiCodesInTrick.size();
        tricksWon[winnerSeat]++;
        mindisBySeat[winnerSeat] += mindisInTrick;
        capturedMindisBySeat.get(winnerSeat).addAll(mindiCodesInTrick);
        teamTricks[winnerTeam]++;
        teamMindis[winnerTeam] += mindisInTrick;
        teamCapturedMindis.get(winnerTeam).addAll(mindiCodesInTrick);

        lastTrick = currentTrick.stream()
                .map(p -> new PlayerGameView.TrickCardView(p.seatIndex(), p.card().code()))
                .toList();
        lastTrickWinnerSeat = winnerSeat;
        currentTrick.clear();
        leadSuit = null;

        String mindiNote = mindisInTrick > 0
                ? " (+" + mindisInTrick + " Mindi" + (mindisInTrick > 1 ? "s" : "") + "!)"
                : "";
        String sideNote = teamMode ? " (" + teamLabel(winnerTeam) + ")" : "";
        addLog("Trick " + trickNumber + " won by Seat " + (winnerSeat + 1) + sideNote + mindiNote);

        if (trickNumber >= totalTricks) {
            finishGame();
        } else {
            trickNumber++;
            currentTurnSeat = winnerSeat;
        }
    }

    private void finishGame() {
        phase = GamePhase.COMPLETED;
        boolean kot = false;
        String winningSide;
        String summary;
        List<GameResult.SeatResult> seatResults = new ArrayList<>(playerCount);

        if (teamMode) {
            int winningTeam;
            if (teamMindis[0] > teamMindis[1]) {
                winningTeam = 0;
                kot = teamMindis[0] == totalMindis;
            } else if (teamMindis[1] > teamMindis[0]) {
                winningTeam = 1;
                kot = teamMindis[1] == totalMindis;
            } else {
                winningTeam = teamTricks[0] >= teamTricks[1] ? 0 : 1;
            }

            winningSide = teamLabel(winningTeam);
            summary = kot
                    ? winningSide + " wins by KOT! (" + totalMindis + "–0 Mindis)"
                    : winningSide + " wins (" + teamMindis[winningTeam] + "–" + teamMindis[1 - winningTeam]
                    + " Mindis, " + teamTricks[winningTeam] + "–" + teamTricks[1 - winningTeam] + " tricks)";
            addLog("Match over! " + summary);

            for (int s = 0; s < playerCount; s++) {
                int t = teamOf(s);
                boolean won = t == winningTeam;
                int score = teamMindis[t] * 10 + teamTricks[t];
                seatResults.add(new GameResult.SeatResult(
                        s,
                        teamLabel(t),
                        score,
                        mindisBySeat[s],
                        tricksWon[s],
                        won,
                        won && kot
                ));
            }
        } else {
            // Solo free-for-all for odd player counts (5, 7)
            int bestSeat = 0;
            for (int s = 1; s < playerCount; s++) {
                if (mindisBySeat[s] > mindisBySeat[bestSeat]
                        || (mindisBySeat[s] == mindisBySeat[bestSeat] && tricksWon[s] > tricksWon[bestSeat])) {
                    bestSeat = s;
                }
            }
            kot = mindisBySeat[bestSeat] == totalMindis;
            winningSide = "SEAT_" + (bestSeat + 1);
            summary = kot
                    ? "Seat " + (bestSeat + 1) + " sweeps all " + totalMindis + " Mindis (KOT)!"
                    : "Seat " + (bestSeat + 1) + " wins (" + mindisBySeat[bestSeat]
                    + " Mindis, " + tricksWon[bestSeat] + " tricks)";
            addLog("Match over! " + summary);

            for (int s = 0; s < playerCount; s++) {
                boolean won = s == bestSeat;
                int score = mindisBySeat[s] * 10 + tricksWon[s];
                seatResults.add(new GameResult.SeatResult(
                        s,
                        "SOLO",
                        score,
                        mindisBySeat[s],
                        tricksWon[s],
                        won,
                        won && kot
                ));
            }
        }

        this.result = new GameResult(winningSide, summary, totalTricks, kot, seatResults);
    }

    @Override
    public synchronized GameActionRequest chooseBotAction(int seatIndex) {
        if (phase == GamePhase.SELECTING_TRUMP) {
            Suit strongest = hands.get(seatIndex).stream()
                    .collect(java.util.stream.Collectors.groupingBy(Card::suit, java.util.stream.Collectors.counting()))
                    .entrySet().stream()
                    .max(java.util.Map.Entry.comparingByValue())
                    .map(java.util.Map.Entry::getKey)
                    .orElse(Suit.SPADES);
            return new GameActionRequest(GameActionRequest.ActionType.SELECT_HIDE_TRUMP, null, strongest.getCode(), null, null);
        }

        List<Card> legal = TrickEvaluator.legalCards(hands.get(seatIndex), leadSuit);
        Suit activeTrump = trumpRevealed ? trumpSuit : null;

        Card chosen;
        if (currentTrick.isEmpty()) {
            chosen = legal.stream()
                    .filter(c -> !c.isMindi())
                    .max(Comparator.comparingInt(c -> c.rank().getValue()))
                    .orElse(legal.getFirst());
        } else {
            int currentWinner = TrickEvaluator.determineWinnerSeat(currentTrick, activeTrump);
            boolean partnerWinning = teamMode && teamOf(currentWinner) == teamOf(seatIndex);
            if (partnerWinning) {
                if (currentTrick.size() == playerCount - 1) {
                    chosen = legal.stream()
                            .filter(Card::isMindi)
                            .findFirst()
                            .orElseGet(() -> legal.stream()
                                    .min(Comparator.comparingInt(c -> c.rank().getValue()))
                                    .orElse(legal.getFirst()));
                } else {
                    chosen = legal.stream()
                            .filter(c -> !c.isMindi())
                            .min(Comparator.comparingInt(c -> c.rank().getValue()))
                            .orElse(legal.getFirst());
                }
            } else {
                List<Card> winningOptions = legal.stream()
                        .filter(c -> {
                            List<TrickEvaluator.TrickPlay> sim = new ArrayList<>(currentTrick);
                            sim.add(new TrickEvaluator.TrickPlay(seatIndex, c));
                            return TrickEvaluator.determineWinnerSeat(sim, activeTrump) == seatIndex;
                        })
                        .sorted(Comparator.comparingInt(c -> (activeTrump != null && c.suit() == activeTrump ? 100 : 0) + c.rank().getValue()))
                        .toList();
                if (!winningOptions.isEmpty()) {
                    chosen = winningOptions.getFirst();
                } else {
                    chosen = legal.stream()
                            .filter(c -> !c.isMindi())
                            .min(Comparator.comparingInt(c -> c.rank().getValue()))
                            .orElse(legal.stream().min(Comparator.comparingInt(c -> c.rank().getValue())).orElse(legal.getFirst()));
                }
            }
        }
        return new GameActionRequest(GameActionRequest.ActionType.PLAY_CARD, chosen.code(), null, null, null);
    }

    @Override
    public synchronized PlayerGameView viewForSeat(int seatIndex) {
        boolean viewerCanSeeTrump = trumpRevealed
                || (variant == GameVariant.HIDE_TRUMP && trumpSuit != null && seatIndex == trumpChooserSeat);
        Suit visibleTrump = viewerCanSeeTrump ? trumpSuit : null;
        List<Card> sortedHand = HandSorter.sort(hands.get(seatIndex), visibleTrump);
        List<String> handCodes = sortedHand.stream().map(Card::code).toList();
        List<String> legalCodes = (phase == GamePhase.PLAYING && seatIndex == currentTurnSeat)
                ? TrickEvaluator.legalCards(sortedHand, leadSuit).stream().map(Card::code).toList()
                : List.of();

        int[] counts = new int[playerCount];
        List<List<String>> capturedCopies = new ArrayList<>(playerCount);
        for (int i = 0; i < playerCount; i++) {
            counts[i] = hands.get(i).size();
            capturedCopies.add(List.copyOf(capturedMindisBySeat.get(i)));
        }
        List<PlayerGameView.TrickCardView> trickViews = currentTrick.stream()
                .map(p -> new PlayerGameView.TrickCardView(p.seatIndex(), p.card().code()))
                .toList();

        return new PlayerGameView(
                GameType.MINDI,
                variant,
                phase,
                playerCount,
                totalTricks,
                totalMindis,
                deckCount,
                removedCardsCount,
                removedCardsSummary,
                teamMode,
                seatIndex,
                dealerSeat,
                currentTurnSeat,
                trickNumber,
                visibleTrump != null ? visibleTrump.getCode() : null,
                trumpRevealed,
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
                mindisBySeat.clone(),
                capturedCopies,
                teamMindis.clone(),
                teamTricks.clone(),
                List.of(List.copyOf(teamCapturedMindis.get(0)), List.copyOf(teamCapturedMindis.get(1))),
                null,
                List.copyOf(eventLog),
                result
        );
    }

    @Override
    public synchronized GameResult getResult() {
        return result;
    }

    private int teamOf(int seat) {
        return seat % 2;
    }

    private String teamLabel(int teamIndex) {
        return teamIndex == 0 ? "TEAM_A" : "TEAM_B";
    }

    private void addLog(String message) {
        eventLog.addLast(message);
        while (eventLog.size() > MAX_LOG) {
            eventLog.pollFirst();
        }
    }
}
