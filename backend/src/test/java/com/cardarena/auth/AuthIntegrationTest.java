package com.cardarena.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;

    @Test
    void playerSessionCreateRenameRefreshAndRejectUnauthorized() throws Exception {
        MvcResult guestRes = mockMvc.perform(post("/api/v1/auth/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"Quick Tester\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.displayName").value("Quick Tester"))
                .andReturn();

        JsonNode json = objectMapper.readTree(guestRes.getResponse().getContentAsString());
        String token = json.get("accessToken").asText();
        Cookie refreshCookie = guestRes.getResponse().getCookie(AuthController.REFRESH_COOKIE_NAME);
        assertThat(refreshCookie).isNotNull();

        // /me succeeds with valid session token
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Quick Tester"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // Player can rename themselves anytime
        mockMvc.perform(patch("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"Jayesh King\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Jayesh King"));

        // Invalid token rejected
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized());

        // Refresh rotates token
        MvcResult refreshRes = mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(refreshCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();
        Cookie newRefreshCookie = refreshRes.getResponse().getCookie(AuthController.REFRESH_COOKIE_NAME);
        assertThat(newRefreshCookie).isNotNull();
        assertThat(newRefreshCookie.getValue()).isNotEqualTo(refreshCookie.getValue());

        // Reusing revoked refresh token fails
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(refreshCookie))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void persistentDeviceKeyResumesSamePlayerAndStoresOnlySha256Hash() throws Exception {
        String rawDeviceA = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";
        String rawDeviceB = "ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100";

        // Reject too-short weak device keys
        mockMvc.perform(post("/api/v1/auth/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_DEVICE_ID"));

        // First visit on Device A creates player
        MvcResult firstVisit = mockMvc.perform(post("/api/v1/auth/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"" + rawDeviceA + "\",\"displayName\":\"Aarav\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.displayName").value("Aarav"))
                .andReturn();
        JsonNode firstJson = objectMapper.readTree(firstVisit.getResponse().getContentAsString());
        String userIdA = firstJson.at("/user/id").asText();
        String usernameA = firstJson.at("/user/username").asText();

        // Only SHA-256 hash stored, never the raw secret key
        User stored = userRepository.findById(java.util.UUID.fromString(userIdA)).orElseThrow();
        assertThat(stored.getDeviceIdHash()).isNotNull().hasSize(64).isNotEqualTo(rawDeviceA);

        // Returning visit on Device A (even without cookies or with a different fallback name) resumes SAME user
        MvcResult returnVisit = mockMvc.perform(post("/api/v1/auth/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"" + rawDeviceA + "\",\"displayName\":\"Old Local Name\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode returnJson = objectMapper.readTree(returnVisit.getResponse().getContentAsString());
        assertThat(returnJson.at("/user/id").asText()).isEqualTo(userIdA);
        assertThat(returnJson.at("/user/username").asText()).isEqualTo(usernameA);
        assertThat(returnJson.at("/user/displayName").asText()).isEqualTo("Aarav");

        // Different Device B creates a distinct player
        MvcResult otherDevice = mockMvc.perform(post("/api/v1/auth/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"" + rawDeviceB + "\",\"displayName\":\"Priya\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String userIdB = objectMapper.readTree(otherDevice.getResponse().getContentAsString()).at("/user/id").asText();
        assertThat(userIdB).isNotEqualTo(userIdA);

        // Legacy session without device key can bind a device key once and resume it later
        MvcResult legacy = mockMvc.perform(post("/api/v1/auth/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"Legacy Player\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode legacyJson = objectMapper.readTree(legacy.getResponse().getContentAsString());
        String legacyToken = legacyJson.get("accessToken").asText();
        String legacyId = legacyJson.at("/user/id").asText();
        String legacyDevice = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";

        mockMvc.perform(post("/api/v1/auth/device")
                        .header("Authorization", "Bearer " + legacyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"" + legacyDevice + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bound").value(true));

        MvcResult resumedLegacy = mockMvc.perform(post("/api/v1/auth/guest")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"" + legacyDevice + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        assertThat(objectMapper.readTree(resumedLegacy.getResponse().getContentAsString()).at("/user/id").asText())
                .isEqualTo(legacyId);
    }
}
