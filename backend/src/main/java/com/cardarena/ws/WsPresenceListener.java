package com.cardarena.ws;

import com.cardarena.rooms.RoomService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.security.Principal;

@Component
public class WsPresenceListener {

    private static final Logger log = LoggerFactory.getLogger(WsPresenceListener.class);

    private final RoomService roomService;

    public WsPresenceListener(@Lazy RoomService roomService) {
        this.roomService = roomService;
    }

    @EventListener
    public void onConnected(SessionConnectedEvent event) {
        Principal user = event.getUser();
        if (user != null) {
            roomService.updatePresence(user.getName(), true);
            log.debug("WS presence connected user={}", user.getName());
        }
    }

    @EventListener
    public void onDisconnected(SessionDisconnectEvent event) {
        Principal user = event.getUser();
        if (user != null) {
            roomService.updatePresence(user.getName(), false);
            log.debug("WS presence disconnected user={}", user.getName());
        }
    }
}
