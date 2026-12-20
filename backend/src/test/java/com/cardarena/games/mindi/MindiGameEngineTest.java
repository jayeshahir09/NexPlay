package com.cardarena.games.mindi;

import com.cardarena.common.api.ApiException;
import com.cardarena.games.common.GameActionRequest;
import com.cardarena.games.common.GamePhase;
import com.cardarena.games.common.GameResult;
import com.cardarena.games.common.GameVariant;
import com.cardarena.games.common.PlayerGameView;
import org.junit.jupiter.api.Test;

import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MindiGameEngineTest {

    @Test
    void fullCutTrumpMatchCompletesWithValidInvariants() {
        MindiGameEngine engine = new MindiGameEngine(GameVariant.CUT_TRUMP, 0, new Random(123L));
        int safety = 0;
        while (!engine.isCompleted() && safety++ < 200) {
            int seat = engine.getCurrentTurnSeat();
            GameActionRequest action = engine.chooseBotAction(seat);
            engine.applyAction(seat, action);
        }
        assertThat(engine.isCompleted()).isTrue();
        GameResult result = engine.getResult();
        assertThat(result).isNotNull();
        assertThat(result.seats()).hasSize(4);

        int totalMindis = result.seats().stream().mapToInt(GameResult.SeatResult::mindisWon).sum();
        int totalTricks = result.seats().stream().mapToInt(GameResult.SeatResult::tricksWon).sum();
        assertThat(totalMindis).isEqualTo(4);
        assertThat(totalTricks).isEqualTo(13);
        assertThat(result.seats().stream().filter(GameResult.SeatResult::won).count()).isEqualTo(2);

        PlayerGameView finalView = engine.viewForSeat(0);
        int viewMindisSum = 0;
        for (int m : finalView.mindisWon()) viewMindisSum += m;
        assertThat(viewMindisSum).isEqualTo(4);
        assertThat(finalView.teamCapturedMindis().get(0).size() + finalView.teamCapturedMindis().get(1).size())
                .isEqualTo(4);
        int perSeatMindiCodes = finalView.capturedMindisBySeat().stream().mapToInt(java.util.List::size).sum();
        assertThat(perSeatMindiCodes).isEqualTo(4);
    }

    @Test
    void fullMatchesCompleteForFiveToEightPlayers() {
        for (int players = 5; players <= 8; players++) {
            MindiGameEngine engine = new MindiGameEngine(GameVariant.CUT_TRUMP, 0, players, new Random(100L + players));
            int safety = 0;
            while (!engine.isCompleted() && safety++ < 400) {
                int seat = engine.getCurrentTurnSeat();
                engine.applyAction(seat, engine.chooseBotAction(seat));
            }
            assertThat(engine.isCompleted()).isTrue();
            GameResult result = engine.getResult();
            assertThat(result.seats()).hasSize(players);
            int totalMindis = result.seats().stream().mapToInt(GameResult.SeatResult::mindisWon).sum();
            assertThat(totalMindis).isEqualTo(8);
            int expectedTricks = players == 5 || players == 6 ? 16 : players == 7 ? 14 : 13;
            int totalTricks = result.seats().stream().mapToInt(GameResult.SeatResult::tricksWon).sum();
            assertThat(totalTricks).isEqualTo(expectedTricks);
            PlayerGameView view = engine.viewForSeat(0);
            assertThat(view.playerCount()).isEqualTo(players);
            assertThat(view.totalMindis()).isEqualTo(8);
            assertThat(view.totalTricks()).isEqualTo(expectedTricks);
            assertThat(view.teamMode()).isEqualTo(players % 2 == 0);
        }
    }

    @Test
    void hideTrumpRemainsHiddenFromOtherPlayersUntilRevealed() {
        MindiGameEngine engine = new MindiGameEngine(GameVariant.HIDE_TRUMP, 0, new Random(77L));
        assertThat(engine.getPhase()).isEqualTo(GamePhase.SELECTING_TRUMP);
        int chooser = engine.getCurrentTurnSeat();
        engine.applyAction(chooser, new GameActionRequest(
                GameActionRequest.ActionType.SELECT_HIDE_TRUMP, null, "H", null, null
        ));
        assertThat(engine.getPhase()).isEqualTo(GamePhase.PLAYING);

        // Chooser sees their own hidden choice; everyone else sees null until revealed
        assertThat(engine.viewForSeat(chooser).trumpSuit()).isEqualTo("H");
        assertThat(engine.viewForSeat(chooser).trumpRevealed()).isFalse();
        PlayerGameView otherView = engine.viewForSeat((chooser + 1) % 4);
        assertThat(otherView.trumpSuit()).isNull();
        assertThat(otherView.trumpRevealed()).isFalse();

        // Out-of-turn action rejected
        assertThatThrownBy(() -> engine.applyAction((chooser + 2) % 4,
                new GameActionRequest(GameActionRequest.ActionType.PLAY_CARD, "SA", null, null, null)))
                .isInstanceOf(ApiException.class);
    }
}
