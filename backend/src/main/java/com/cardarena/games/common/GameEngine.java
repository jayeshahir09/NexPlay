package com.cardarena.games.common;

public interface GameEngine {
    GameType getGameType();
    GameVariant getVariant();
    GamePhase getPhase();
    int getCurrentTurnSeat();
    boolean isCompleted();
    void applyAction(int seatIndex, GameActionRequest action);
    GameActionRequest chooseBotAction(int seatIndex);
    PlayerGameView viewForSeat(int seatIndex);
    GameResult getResult();
}
