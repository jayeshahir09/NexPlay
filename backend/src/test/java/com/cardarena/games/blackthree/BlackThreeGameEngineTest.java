package com.cardarena.games.blackthree;

import com.cardarena.cards.Card;
import com.cardarena.cards.Deck;
import com.cardarena.common.api.ApiException;
import com.cardarena.games.common.GameActionRequest;
import com.cardarena.games.common.GamePhase;
import com.cardarena.games.common.GameResult;
import com.cardarena.games.common.PlayerGameView;
import org.junit.jupiter.api.Test;

import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BlackThreeGameEngineTest {

    @Test
    void deckPointsSumToExactly250() {
        int sum = Deck.standard52().stream().mapToInt(BlackThreeGameEngine::cardPoints).sum();
        assertThat(sum).isEqualTo(250);
        assertThat(BlackThreeGameEngine.cardPoints(Card.fromCode("S3"))).isEqualTo(30);
    }

    @Test
    void fullSimulatedBlackThreeMatchCompletesProperly() {
        BlackThreeGameEngine engine = new BlackThreeGameEngine(0, new Random(99L));
        int safety = 0;
        while (!engine.isCompleted() && safety++ < 250) {
            int seat = engine.getCurrentTurnSeat();
            GameActionRequest action = engine.chooseBotAction(seat);
            engine.applyAction(seat, action);
        }
        assertThat(engine.isCompleted()).isTrue();
        GameResult result = engine.getResult();
        assertThat(result).isNotNull();
        assertThat(result.seats()).hasSize(4);
        int totalTricks = result.seats().stream().mapToInt(GameResult.SeatResult::tricksWon).sum();
        assertThat(totalTricks).isEqualTo(13);
        assertThat(result.seats().stream().filter(GameResult.SeatResult::won).count()).isBetween(1L, 3L);
    }

    @Test
    void keepsPointsIndividualUntilBheruRevealsThenCombinesTeams() {
        BlackThreeGameEngine engine = new BlackThreeGameEngine(0, 4, new Random(12L));
        // Bid 150 by seat 1, others pass
        engine.applyAction(engine.getCurrentTurnSeat(),
                new GameActionRequest(GameActionRequest.ActionType.PLACE_BID, null, null, 150, null));
        for (int i = 0; i < 3; i++) {
            engine.applyAction(engine.getCurrentTurnSeat(),
                    new GameActionRequest(GameActionRequest.ActionType.PASS_BID, null, null, null, null));
        }
        int bidder = engine.getCurrentTurnSeat();
        // Select trump & valid partner card
        GameActionRequest pick = engine.chooseBotAction(bidder);
        engine.applyAction(bidder, pick);

        boolean sawSoloBeforeReveal = false;
        boolean sawCombinedAfterReveal = false;
        int safety = 0;
        while (!engine.isCompleted() && safety++ < 100) {
            PlayerGameView v = engine.viewForSeat(0);
            if (v.blackThree().revealedPartnerSeats().isEmpty()) {
                assertThat(v.blackThree().teamsCombined()).isFalse();
                assertThat(v.blackThree().bidderTeamPoints()).isZero();
                assertThat(v.blackThree().defenderTeamPoints()).isZero();
                sawSoloBeforeReveal = true;
            } else {
                assertThat(v.blackThree().teamsCombined()).isTrue();
                int sum = 0;
                for (int p : v.blackThree().capturedPoints()) sum += p;
                assertThat(v.blackThree().bidderTeamPoints() + v.blackThree().defenderTeamPoints()).isEqualTo(sum);
                sawCombinedAfterReveal = true;
            }
            int seat = engine.getCurrentTurnSeat();
            engine.applyAction(seat, engine.chooseBotAction(seat));
        }
        assertThat(sawSoloBeforeReveal).isTrue();
        assertThat(sawCombinedAfterReveal).isTrue();
    }

    @Test
    void fullMatchesCompleteForFiveToEightPlayersWithThreeOfSpadesKept() {
        for (int players = 5; players <= 8; players++) {
            BlackThreeGameEngine engine = new BlackThreeGameEngine(0, players, new Random(200L + players));
            int safety = 0;
            while (!engine.isCompleted() && safety++ < 500) {
                int seat = engine.getCurrentTurnSeat();
                engine.applyAction(seat, engine.chooseBotAction(seat));
            }
            assertThat(engine.isCompleted()).isTrue();
            GameResult result = engine.getResult();
            assertThat(result.seats()).hasSize(players);
            int expectedTricks = players == 5 || players == 6 ? 16 : players == 7 ? 14 : 13;
            int totalTricks = result.seats().stream().mapToInt(GameResult.SeatResult::tricksWon).sum();
            assertThat(totalTricks).isEqualTo(expectedTricks);
            PlayerGameView view = engine.viewForSeat(0);
            assertThat(view.blackThree().maxPoints()).isEqualTo(500);
            assertThat(view.totalTricks()).isEqualTo(expectedTricks);
        }
    }

    @Test
    void allPassAssignsDealerMinBidAndRejectsOwnCardAsPartner() {
        BlackThreeGameEngine engine = new BlackThreeGameEngine(0, new Random(55L));
        for (int i = 0; i < 4; i++) {
            int seat = engine.getCurrentTurnSeat();
            engine.applyAction(seat, new GameActionRequest(GameActionRequest.ActionType.PASS_BID, null, null, null, null));
        }
        assertThat(engine.getPhase()).isEqualTo(GamePhase.CALLING_PARTNER);
        int bidder = engine.getCurrentTurnSeat();
        assertThat(bidder).isEqualTo(0);

        PlayerGameView view = engine.viewForSeat(bidder);
        String ownCard = view.yourHand().getFirst();
        assertThatThrownBy(() -> engine.applyAction(bidder, new GameActionRequest(
                GameActionRequest.ActionType.SELECT_TRUMP_AND_PARTNER, null, "S", null, ownCard
        ))).isInstanceOf(ApiException.class);
    }
}
