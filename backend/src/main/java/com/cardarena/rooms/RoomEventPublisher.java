package com.cardarena.rooms;

import java.util.Map;

/**
 * Decouples RoomService from STOMP messaging for clean unit testing and future Redis relay swap.
 */
public interface RoomEventPublisher {
    void publishLobbyUpdate(GameRoom room);
    void publishGameState(GameRoom room);
    void sendUserError(String username, String code, String message);
}
