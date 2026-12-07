package org.learn.security;

import org.learn.enums.UserRole;

import java.time.Instant;
import java.util.UUID;

/** Claims из JWT-токена. */
public record JwtClaims(UUID userId, UserRole role, Instant expiresAt) {}
