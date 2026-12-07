package org.learn.security;

import org.learn.enums.UserRole;

import java.util.UUID;

/**
 * Идентификация текущего пользователя, извлечённая из заголовков
 * {@code X-User-Id} и {@code X-User-Role}.
 */
public record CurrentUser(UUID id, UserRole role) {}
