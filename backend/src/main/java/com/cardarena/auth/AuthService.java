package com.cardarena.auth;

import com.cardarena.common.api.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final int MIN_DEVICE_ID_LENGTH = 16;
    private static final int MAX_DEVICE_ID_LENGTH = 128;
    private static final List<String> AVATAR_COLORS = List.of(
            "#10b981", "#f59e0b", "#38bdf8", "#f43f5e", "#a855f7", "#14b8a6", "#fb7185", "#eab308"
    );

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final ConcurrentHashMap<String, String> lastNameByIp = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, AtomicInteger> ipGuestCounters = new ConcurrentHashMap<>();

    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public IssuedAuth createGuestSession(String requestedDisplayName) {
        return createGuestSession(requestedDisplayName, null, null);
    }

    @Transactional
    public IssuedAuth createGuestSession(String requestedDisplayName, String clientIp) {
        return createGuestSession(requestedDisplayName, null, clientIp);
    }

    @Transactional
    public IssuedAuth createGuestSession(String requestedDisplayName, String rawDeviceId, String clientIp) {
        String deviceHash = hashDeviceIdOrNull(rawDeviceId);

        if (deviceHash != null) {
            Optional<User> existing = userRepository.findByDeviceIdHash(deviceHash);
            if (existing.isPresent()) {
                User returningUser = existing.get();
                if (requestedDisplayName != null && !requestedDisplayName.isBlank()
                        && returningUser.getDisplayName().startsWith("Player ")) {
                    String cleaned = sanitizeDisplayName(requestedDisplayName);
                    if (cleaned.length() >= 2) {
                        returningUser.setDisplayName(cleaned);
                        userRepository.save(returningUser);
                    }
                }
                log.info("Resumed persistent device session id={} username={}", returningUser.getId(), returningUser.getUsername());
                return issueTokensFor(returningUser);
            }
        }

        String ipKey = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        int seq = ipGuestCounters.computeIfAbsent(ipKey, k -> new AtomicInteger(0)).incrementAndGet();
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toLowerCase(Locale.ROOT);
        String username = "guest_" + suffix;

        String displayName;
        if (requestedDisplayName != null && !requestedDisplayName.isBlank()) {
            displayName = sanitizeDisplayName(requestedDisplayName);
            lastNameByIp.put(ipKey, displayName);
        } else {
            String previous = lastNameByIp.get(ipKey);
            if (previous != null && seq > 1) {
                displayName = sanitizeDisplayName(previous + " " + seq);
            } else {
                displayName = "Player " + suffix.substring(0, 4).toUpperCase(Locale.ROOT);
            }
        }

        UUID userId = UUID.randomUUID();
        String color = AVATAR_COLORS.get(Math.floorMod(username.hashCode(), AVATAR_COLORS.size()));
        User guest = new User(
                userId,
                username,
                username + "@guest.cardarena.local",
                displayName,
                passwordEncoder.encode(UUID.randomUUID().toString()),
                color
        );
        if (deviceHash != null) {
            guest.setDeviceIdHash(deviceHash);
        }

        try {
            userRepository.saveAndFlush(guest);
        } catch (DataIntegrityViolationException ex) {
            // Concurrent first-visit requests from two tabs with the same deviceId: resume the winning row.
            if (deviceHash != null) {
                User concurrentWinner = userRepository.findByDeviceIdHash(deviceHash)
                        .orElseThrow(() -> ex);
                log.info("Resumed concurrent device session id={} username={}", concurrentWinner.getId(), concurrentWinner.getUsername());
                return issueTokensFor(concurrentWinner);
            }
            throw ex;
        }

        log.info("Created automatic player session id={} username={} deviceBound={}", userId, username, deviceHash != null);
        return issueTokensFor(guest);
    }

    @Transactional
    public void bindDeviceKeyIfUnset(UUID userId, String rawDeviceId) {
        String deviceHash = hashDeviceIdOrNull(rawDeviceId);
        if (deviceHash == null) {
            throw ApiException.badRequest("INVALID_DEVICE_ID", "A valid device key is required.");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Player profile not found."));
        if (deviceHash.equals(user.getDeviceIdHash())) {
            return;
        }
        if (user.getDeviceIdHash() != null) {
            return;
        }
        Optional<User> owner = userRepository.findByDeviceIdHash(deviceHash);
        if (owner.isPresent() && !owner.get().getId().equals(userId)) {
            throw ApiException.conflict("DEVICE_ALREADY_BOUND", "Device key is already linked to another player.");
        }
        user.setDeviceIdHash(deviceHash);
        userRepository.save(user);
        log.info("Bound persistent device key to existing userId={}", userId);
    }

    @Transactional
    public AuthDtos.UserProfile updateDisplayName(UUID userId, String rawName, String clientIp) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Player profile not found."));
        String cleaned = sanitizeDisplayName(rawName);
        if (cleaned.length() < 2) {
            throw ApiException.badRequest("INVALID_NAME", "Name must be at least 2 characters.");
        }
        user.setDisplayName(cleaned);
        userRepository.save(user);
        if (clientIp != null && !clientIp.isBlank()) {
            lastNameByIp.put(clientIp.trim(), cleaned);
        }
        log.info("Updated display name userId={} displayName={}", userId, cleaned);
        return AuthDtos.UserProfile.from(user);
    }

    private String hashDeviceIdOrNull(String rawDeviceId) {
        if (rawDeviceId == null || rawDeviceId.isBlank()) {
            return null;
        }
        String trimmed = rawDeviceId.trim();
        if (trimmed.length() < MIN_DEVICE_ID_LENGTH || trimmed.length() > MAX_DEVICE_ID_LENGTH) {
            throw ApiException.badRequest(
                    "INVALID_DEVICE_ID",
                    "Device key must be between " + MIN_DEVICE_ID_LENGTH + " and " + MAX_DEVICE_ID_LENGTH + " characters."
            );
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(trimmed.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable.", ex);
        }
    }

    private String sanitizeDisplayName(String raw) {
        String cleaned = raw == null ? "" : raw.replaceAll("[\\p{Cntrl}]+", "").trim();
        if (cleaned.length() > 24) {
            cleaned = cleaned.substring(0, 24).trim();
        }
        return cleaned.isEmpty() ? "Player" : cleaned;
    }

    @Transactional
    public IssuedAuth refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw ApiException.unauthorized("MISSING_REFRESH_TOKEN", "Session token is missing.");
        }
        String hash = jwtService.hashRefreshToken(rawRefreshToken.trim());
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Session expired."));

        if (!existing.isUsable()) {
            if (existing.isRevoked()) {
                refreshTokenRepository.revokeAllForUser(existing.getUser().getId());
                log.warn("Revoked refresh token reuse detected for userId={}", existing.getUser().getId());
            }
            throw ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Session expired.");
        }

        existing.revoke();
        refreshTokenRepository.save(existing);
        return issueTokensFor(existing.getUser());
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserProfile getProfile(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Player profile not found."));
        return AuthDtos.UserProfile.from(user);
    }

    @Transactional(readOnly = true)
    public User getUserEntity(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Player profile not found."));
    }

    private IssuedAuth issueTokensFor(User user) {
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefresh = jwtService.generateRawRefreshToken();
        String refreshHash = jwtService.hashRefreshToken(rawRefresh);
        Instant refreshExpiry = Instant.now().plusMillis(jwtService.getRefreshExpirationMs());

        refreshTokenRepository.save(new RefreshToken(UUID.randomUUID(), user, refreshHash, refreshExpiry));

        AuthDtos.AuthResponse response = new AuthDtos.AuthResponse(
                accessToken,
                jwtService.getAccessExpirationMs(),
                AuthDtos.UserProfile.from(user)
        );
        return new IssuedAuth(response, rawRefresh);
    }

    public record IssuedAuth(AuthDtos.AuthResponse response, String rawRefreshToken) {}
}
