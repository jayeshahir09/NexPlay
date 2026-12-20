package com.cardarena.auth;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.Arrays;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    public static final String REFRESH_COOKIE_NAME = "ca_refresh";

    private final AuthService authService;
    private final JwtService jwtService;
    private final com.cardarena.rooms.RoomService roomService;
    private final boolean cookieSecure;
    private final String cookieSameSite;

    public AuthController(
            AuthService authService,
            JwtService jwtService,
            @org.springframework.context.annotation.Lazy com.cardarena.rooms.RoomService roomService,
            @Value("${app.jwt.cookie-secure:false}") boolean cookieSecure,
            @Value("${app.jwt.cookie-same-site:Lax}") String cookieSameSite
    ) {
        this.authService = authService;
        this.jwtService = jwtService;
        this.roomService = roomService;
        this.cookieSecure = cookieSecure;
        this.cookieSameSite = cookieSameSite;
    }

    @PostMapping("/guest")
    public ResponseEntity<AuthDtos.AuthResponse> guest(
            HttpServletRequest request,
            @RequestBody(required = false) Map<String, String> body
    ) {
        String displayName = body != null ? body.get("displayName") : null;
        AuthService.IssuedAuth issued = authService.createGuestSession(displayName, resolveClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(issued.rawRefreshToken(),
                        Duration.ofMillis(jwtService.getRefreshExpirationMs())).toString())
                .body(issued.response());
    }

    @PostMapping("/register")
    public ResponseEntity<AuthDtos.AuthResponse> register(@Valid @RequestBody AuthDtos.RegisterRequest request) {
        AuthService.IssuedAuth issued = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(issued.rawRefreshToken(),
                        Duration.ofMillis(jwtService.getRefreshExpirationMs())).toString())
                .body(issued.response());
    }

    @PostMapping("/login")
    public ResponseEntity<AuthDtos.AuthResponse> login(@Valid @RequestBody AuthDtos.LoginRequest request) {
        AuthService.IssuedAuth issued = authService.login(request);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(issued.rawRefreshToken(),
                        Duration.ofMillis(jwtService.getRefreshExpirationMs())).toString())
                .body(issued.response());
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthDtos.AuthResponse> refresh(
            HttpServletRequest request,
            @RequestBody(required = false) AuthDtos.RefreshRequest body
    ) {
        String rawToken = extractRefreshCookie(request);
        if (rawToken == null && body != null) {
            rawToken = body.refreshToken();
        }
        AuthService.IssuedAuth issued = authService.refresh(rawToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie(issued.rawRefreshToken(),
                        Duration.ofMillis(jwtService.getRefreshExpirationMs())).toString())
                .body(issued.response());
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(HttpServletRequest request) {
        String rawToken = extractRefreshCookie(request);
        authService.logout(rawToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildRefreshCookie("", Duration.ZERO).toString())
                .body(Map.of("message", "Signed out successfully."));
    }

    @GetMapping("/me")
    public AuthDtos.UserProfile me(@AuthenticationPrincipal AuthenticatedUser user) {
        return authService.getProfile(user.id());
    }

    @PatchMapping("/me")
    public AuthDtos.UserProfile updateMe(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody AuthDtos.UpdateProfileRequest body,
            HttpServletRequest request
    ) {
        AuthDtos.UserProfile updated = authService.updateDisplayName(user.id(), body.displayName(), resolveClientIp(request));
        roomService.updatePlayerDisplayName(user.id(), updated.displayName());
        return updated;
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private ResponseCookie buildRefreshCookie(String value, Duration maxAge) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, value)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path("/api/v1/auth")
                .maxAge(maxAge)
                .build();
    }

    private String extractRefreshCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        return Arrays.stream(cookies)
                .filter(c -> REFRESH_COOKIE_NAME.equals(c.getName()))
                .map(Cookie::getValue)
                .findFirst()
                .orElse(null);
    }
}
