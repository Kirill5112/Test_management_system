package org.learn.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.learn.enums.UserRole;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

/**
 * Выпуск и проверка JWT (HS256).
 *
 * <p>Plain class — НЕ {@code @Component}. Каждый сервис регистрирует
 * собственный бин через {@code @Configuration} (см. {@code JwtConfig}
 * в repository-service).
 */
public class JwtTokenCodec {

    private final SecretKey key;
    private final Duration ttl;

    /**
     * @param secret секрет (минимум 32 байта для HS256)
     * @param ttl    время жизни токена
     */
    public JwtTokenCodec(String secret, Duration ttl) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.ttl = ttl;
    }

    /** Выпускает токен для пользователя с указанными id и ролью. */
    public String issue(UUID userId, UserRole role) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(userId.toString())
                .claim("role", role.name())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)))
                .signWith(key)
                .compact();
    }

    /**
     * Проверяет подпись и срок, возвращает claims.
     *
     * @throws io.jsonwebtoken.JwtException при невалидном токене
     */
    public JwtClaims parse(String token) {
        Claims c = Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();

        return new JwtClaims(
                UUID.fromString(c.getSubject()),
                UserRole.valueOf(c.get("role", String.class)),
                c.getExpiration().toInstant()
        );
    }

    public Duration getTtl() {
        return ttl;
    }
}
