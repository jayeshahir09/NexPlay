package com.cardarena.rooms;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RoomIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;

    private String registerAndGetToken(String suffix) throws Exception {
        String body = """
                {
                  "username": "roomu_%s",
                  "email": "roomu_%s@example.com",
                  "password": "Password123!",
                  "displayName": "User %s"
                }
                """.formatted(suffix, suffix, suffix);
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    @Test
    void enforcesFourPlayerCapAndPrivateHandsOnStart() throws Exception {
        String t1 = registerAndGetToken("a");
        String t2 = registerAndGetToken("b");
        String t3 = registerAndGetToken("c");
        String t4 = registerAndGetToken("d");
        String t5 = registerAndGetToken("e");

        MvcResult createRes = mockMvc.perform(post("/api/v1/rooms")
                        .header("Authorization", "Bearer " + t1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"gameType": "MINDI", "variant": "CUT_TRUMP", "isPublic": true}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").isNotEmpty())
                .andReturn();
        String code = objectMapper.readTree(createRes.getResponse().getContentAsString()).get("code").asText();

        mockMvc.perform(post("/api/v1/rooms/" + code + "/join").header("Authorization", "Bearer " + t2))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/rooms/" + code + "/join").header("Authorization", "Bearer " + t3))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/rooms/" + code + "/join").header("Authorization", "Bearer " + t4))
                .andExpect(status().isOk());

        // 5th player strictly rejected
        mockMvc.perform(post("/api/v1/rooms/" + code + "/join").header("Authorization", "Bearer " + t5))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ROOM_FULL"));

        // Non-host cannot start
        mockMvc.perform(post("/api/v1/rooms/" + code + "/start").header("Authorization", "Bearer " + t2))
                .andExpect(status().isForbidden());

        // Host starts — each player gets 13 unique private cards
        MvcResult startRes = mockMvc.perform(post("/api/v1/rooms/" + code + "/start").header("Authorization", "Bearer " + t1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_GAME"))
                .andExpect(jsonPath("$.game.yourHand.length()").value(13))
                .andReturn();

        MvcResult p2State = mockMvc.perform(get("/api/v1/rooms/" + code).header("Authorization", "Bearer " + t2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.game.yourHand.length()").value(13))
                .andReturn();

        JsonNode p1Hand = objectMapper.readTree(startRes.getResponse().getContentAsString()).at("/game/yourHand");
        JsonNode p2Hand = objectMapper.readTree(p2State.getResponse().getContentAsString()).at("/game/yourHand");
        assertThat(p1Hand).isNotEqualTo(p2Hand);

        // Unauthorized 5th player cannot inspect an active match
        mockMvc.perform(get("/api/v1/rooms/" + code).header("Authorization", "Bearer " + t5))
                .andExpect(status().isForbidden());

        // Turn timer deadline is populated for human players (15 seconds)
        JsonNode startJson = objectMapper.readTree(startRes.getResponse().getContentAsString());
        assertThat(startJson.at("/game/turnDurationSeconds").asInt()).isEqualTo(15);
        assertThat(startJson.at("/game/turnDeadlineEpochMs").asLong()).isGreaterThan(0L);

        // Odd player counts (5, 7) are strictly rejected for Mindi
        mockMvc.perform(post("/api/v1/rooms")
                        .header("Authorization", "Bearer " + t1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"gameType": "MINDI", "variant": "CUT_TRUMP", "isPublic": true, "maxPlayers": 5}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("MINDI_REQUIRES_EVEN_PLAYERS"));
    }

    @Test
    void createsAndStartsSixPlayerMindiRoomWithSixteenCardHands() throws Exception {
        String host = registerAndGetToken("sixhost");
        MvcResult createRes = mockMvc.perform(post("/api/v1/rooms")
                        .header("Authorization", "Bearer " + host)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"gameType": "MINDI", "variant": "CUT_TRUMP", "isPublic": false, "maxPlayers": 6, "quickBotMatch": true}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.maxPlayers").value(6))
                .andExpect(jsonPath("$.seats.length()").value(6))
                .andExpect(jsonPath("$.status").value("IN_GAME"))
                .andExpect(jsonPath("$.game.playerCount").value(6))
                .andExpect(jsonPath("$.game.totalTricks").value(16))
                .andExpect(jsonPath("$.game.totalMindis").value(8))
                .andExpect(jsonPath("$.game.removedCardsCount").value(8))
                .andExpect(jsonPath("$.game.yourHand.length()").value(16))
                .andReturn();
        assertThat(createRes.getResponse().getContentAsString()).isNotBlank();
    }
}
