package com.cardarena.games.common;

import java.util.List;

public record GameResult(
        String winningSide,
        String summary,
        int roundsPlayed,
        boolean kot,
        List<SeatResult> seats
) {
    public record SeatResult(
            int seatIndex,
            String team,
            int score,
            int mindisWon,
            int tricksWon,
            boolean won,
            boolean kot
    ) {}
}
