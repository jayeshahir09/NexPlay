package com.cardarena.rooms;

import com.cardarena.auth.AuthenticatedUser;
import com.cardarena.games.common.GameActionRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/rooms")
public class RoomController {

    private final RoomService roomService;

    public RoomController(RoomService roomService) {
        this.roomService = roomService;
    }

    @GetMapping
    public List<RoomDtos.RoomSummary> listPublicRooms() {
        return roomService.listPublicRooms();
    }

    @PostMapping
    public ResponseEntity<RoomDtos.RoomStateResponse> createRoom(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody RoomDtos.CreateRoomRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(roomService.createRoom(user.id(), request));
    }

    @GetMapping("/{code}")
    public RoomDtos.RoomStateResponse getRoom(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.getRoomState(code, user.id());
    }

    @PostMapping("/{code}/join")
    public RoomDtos.RoomStateResponse joinRoom(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.joinRoom(code, user.id());
    }

    @PostMapping("/{code}/bots")
    public RoomDtos.RoomStateResponse addBot(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.addBot(code, user.id());
    }

    @DeleteMapping("/{code}/bots/{seatIndex}")
    public RoomDtos.RoomStateResponse removeBot(
            @PathVariable String code,
            @PathVariable int seatIndex,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.removeBot(code, user.id(), seatIndex);
    }

    @PostMapping("/{code}/leave")
    public RoomDtos.RoomStateResponse leaveRoom(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.leaveRoom(code, user.id());
    }

    @PostMapping("/{code}/start")
    public RoomDtos.RoomStateResponse startGame(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.startGame(code, user.id());
    }

    @PostMapping("/{code}/rematch")
    public RoomDtos.RoomStateResponse rematch(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.rematch(code, user.id());
    }

    @PostMapping("/{code}/action")
    public RoomDtos.RoomStateResponse actionRest(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestBody GameActionRequest action
    ) {
        return roomService.applyAction(code, user.id(), action);
    }

    @GetMapping("/{code}/chat")
    public List<RoomDtos.ChatMessage> getChat(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return roomService.getChatHistory(code, user.id());
    }

    @PostMapping("/{code}/chat")
    public RoomDtos.ChatMessage postChatRest(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestBody RoomDtos.ChatSendRequest request
    ) {
        return roomService.postChatMessage(code, user.id(), request != null ? request.text() : null);
    }
}
