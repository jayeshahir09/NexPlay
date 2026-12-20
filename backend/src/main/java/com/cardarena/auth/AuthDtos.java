package com.cardarena.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank(message = "Username is required")
            @Size(min = 3, max = 24, message = "Username must be 3 to 24 characters")
            @Pattern(regexp = "^[a-zA-Z0-9_]+$", message = "Username may only contain letters, numbers, and underscores")
            String username,

            @NotBlank(message = "Email is required")
            @Email(message = "Please enter a valid email address")
            @Size(max = 255)
            String email,

            @NotBlank(message = "Password is required")
            @Size(min = 8, max = 72, message = "Password must be 8 to 72 characters")
            String password,

            @Size(min = 2, max = 32, message = "Display name must be 2 to 32 characters")
            String displayName
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Username or email is required")
            String identifier,

            @NotBlank(message = "Password is required")
            String password
    ) {}

    public record RefreshRequest(
            String refreshToken
    ) {}

    public record UpdateProfileRequest(
            @NotBlank(message = "Name is required")
            @Size(min = 2, max = 24, message = "Name must be 2 to 24 characters")
            String displayName
    ) {}

    public record UserProfile(
            UUID id,
            String username,
            String email,
            String displayName,
            String role,
            String avatarColor,
            Instant createdAt
    ) {
        public static UserProfile from(User user) {
            return new UserProfile(
                    user.getId(),
                    user.getUsername(),
                    user.getEmail(),
                    user.getDisplayName(),
                    user.getRole(),
                    user.getAvatarColor(),
                    user.getCreatedAt()
            );
        }
    }

    public record AuthResponse(
            String accessToken,
            long expiresInMs,
            UserProfile user
    ) {}
}
