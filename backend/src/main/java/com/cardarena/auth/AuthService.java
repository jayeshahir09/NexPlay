package com.cardarena.auth;

import com.cardarena.common.api.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final List<String> AVATAR_COLORS = List.of(
            "#10b981", "#f59e0b", "#38bdf8", "#f43f5e", "#a855f7", "#14b8a6", "#fb7185", "#eab308"
    );

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final boolean authEnabled;
    private final ConcurrentHashMap<String, String> lastNameByIp = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, AtomicInteger> ipGuestCounters = new ConcurrentHashMap<>();

    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @org.springframework.beans.factory.annotation.Value("${app.auth.enabled:false}") boolean authEnabled
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.authEnabled = authEnabled;
    }

    @Transactional
    public IssuedAuth createGuestSession(String requestedDisplayName) {
        return createGuestSession(requestedDisplayName, null);
    }

    @Transactional
    public IssuedAuth createGuestSession(String requestedDisplayName, String clientIp) {
        if (authEnabled) {
            throw ApiException.forbidden("GUEST_DISABLED", "Guest mode is disabled. Please sign in.");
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
        userRepository.save(guest);
        log.info("Created temporary guest session id={} username={}", userId, username);
        return issueTokensFor(guest);
    }

    @Transactional
    public AuthDtos.UserProfile updateDisplayName(UUID userId, String rawName, String clientIp) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User account not found."));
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

    private String sanitizeDisplayName(String raw) {
        String cleaned = raw == null ? "" : raw.replaceAll("[\\p{Cntrl}]+", "").trim();
        if (cleaned.length() > 24) {
            cleaned = cleaned.substring(0, 24).trim();
        }
        return cleaned.isEmpty() ? "Player" : cleaned;
    }

    @Transactional
    public IssuedAuth register(AuthDtos.RegisterRequest request) {
        String username = request.username().trim();
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String displayName = (request.displayName() == null || request.displayName().isBlank())
                ? username
                : request.displayName().trim();

        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw ApiException.conflict("USERNAME_TAKEN", "That username is already registered.");
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("EMAIL_TAKEN", "That email address is already registered.");
        }

        UUID userId = UUID.randomUUID();
        String color = AVATAR_COLORS.get(Math.floorMod(username.hashCode(), AVATAR_COLORS.size()));
        User user = new User(
                userId,
                username,
                email,
                displayName,
                passwordEncoder.encode(request.password()),
                color
        );
        userRepository.save(user);
        log.info("Registered new user id={} username={}", userId, username);
        return issueTokensFor(user);
    }

    @Transactional
    public IssuedAuth login(AuthDtos.LoginRequest request) {
        String identifier = request.identifier().trim();
        User user = (identifier.contains("@")
                ? userRepository.findByEmailIgnoreCase(identifier.toLowerCase(Locale.ROOT))
                : userRepository.findByUsernameIgnoreCase(identifier))
                .orElseThrow(() -> ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid username/email or password."));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid username/email or password.");
        }
        return issueTokensFor(user);
    }

    @Transactional
    public IssuedAuth refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw ApiException.unauthorized("MISSING_REFRESH_TOKEN", "Refresh token is missing.");
        }
        String hash = jwtService.hashRefreshToken(rawRefreshToken.trim());
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Session expired. Please sign in again."));

        if (!existing.isUsable()) {
            // Possible token reuse: revoke all active sessions for this user
            if (existing.isRevoked()) {
                refreshTokenRepository.revokeAllForUser(existing.getUser().getId());
                log.warn("Revoked refresh token reuse detected for userId={}", existing.getUser().getId());
            }
            throw ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Session expired. Please sign in again.");
        }

        existing.revoke();
        refreshTokenRepository.save(existing);
        return issueTokensFor(existing.getUser());
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String hash = jwtService.hashRefreshToken(rawRefreshToken.trim());
        refreshTokenRepository.findByTokenHash(hash).ifPresent(rt -> {
            rt.revoke();
            refreshTokenRepository.save(rt);
        });
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserProfile getProfile(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User account not found."));
        return AuthDtos.UserProfile.from(user);
    }

    @Transactional(readOnly = true)
    public User getUserEntity(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User account not found."));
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
