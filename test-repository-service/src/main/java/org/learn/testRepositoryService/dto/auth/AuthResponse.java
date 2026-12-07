package org.learn.testRepositoryService.dto.auth;

import org.learn.testRepositoryService.dto.user.UserResponse;

public record AuthResponse(
        String token,
        UserResponse user
) {}
