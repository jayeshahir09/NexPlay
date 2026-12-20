package com.cardarena.auth;

import java.security.Principal;
import java.util.UUID;

public record AuthenticatedUser(UUID id, String username, String role) implements Principal {
    @Override
    public String getName() {
        return username;
    }
}
