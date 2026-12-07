package org.learn.apiGateway.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.learn.dto.ErrorResponse;
import org.learn.enums.ErrorCode;
import org.learn.security.CurrentUser;
import org.learn.security.JwtClaims;
import org.learn.security.JwtTokenCodec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Проверяет JWT из {@code Authorization: Bearer ...}, заполняет {@link SecurityContextHolder}
 * и оборачивает запрос, подменяя клиентские {@code X-User-Id} / {@code X-User-Role}
 * на claims из токена.
 *
 * <p>Без токена — пропускает цепочку (защищённые пути получит 401 от
 * {@code AuthenticationEntryPoint}).
 */
public class JwtAuthFilter extends OncePerRequestFilter {

    public static final String USER_ID_HEADER = "X-User-Id";
    public static final String USER_ROLE_HEADER = "X-User-Role";

    private static final String BEARER_PREFIX = "Bearer ";

    private static final Logger log = LoggerFactory.getLogger(JwtAuthFilter.class);

    private final JwtTokenCodec codec;
    private final ObjectMapper objectMapper;

    public JwtAuthFilter(JwtTokenCodec codec, ObjectMapper objectMapper) {
        this.codec = codec;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String token = resolveToken(request);

        // Нет токена — пропускаем цепочку (401 выдаст AuthenticationEntryPoint для защищённых путей).
        // Обёртка всё равно нужна: скрываем клиентские X-User-* заголовки.
        if (token == null) {
            filterChain.doFilter(new StripIdentityRequestWrapper(request), response);
            return;
        }

        // Валидация токена.
        JwtClaims claims;
        try {
            claims = codec.parse(token);
        } catch (Exception ex) {
            log.warn("Rejected JWT for {}: {}", request.getRequestURI(), ex.getMessage());
            writeUnauthorized(request, response);
            return;
        }

        // Аутентификация в SecurityContextHolder.
        var authentication = new UsernamePasswordAuthenticationToken(
                new CurrentUser(claims.userId(), claims.role()),
                null,
                List.of(new SimpleGrantedAuthority("ROLE_" + claims.role().name())));
        SecurityContextHolder.getContext().setAuthentication(authentication);

        // Запрос с claims-заголовками.
        filterChain.doFilter(new IdentityHeaderRequestWrapper(request, claims), response);
    }

    private String resolveToken(HttpServletRequest request) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            return null;
        }
        String token = header.substring(BEARER_PREFIX.length()).trim();
        return token.isEmpty() ? null : token;
    }

    private void writeUnauthorized(HttpServletRequest request, HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        ErrorResponse body = new ErrorResponse(
                OffsetDateTime.now(),
                HttpServletResponse.SC_UNAUTHORIZED,
                "Unauthorized",
                ErrorCode.UNAUTHORIZED.getCode(),
                "Invalid or expired token",
                request.getRequestURI(),
                null
        );
        objectMapper.writeValue(response.getWriter(), body);
    }

    // -----------------------------------------------------------------------
    // Обёртки запроса
    // -----------------------------------------------------------------------

    /** Скрывает клиентские X-User-Id / X-User-Role, не подставляет claims. */
    private static final class StripIdentityRequestWrapper extends HttpServletRequestWrapper {

        StripIdentityRequestWrapper(HttpServletRequest request) {
            super(request);
        }

        @Override
        public String getHeader(String name) {
            if (USER_ID_HEADER.equalsIgnoreCase(name) || USER_ROLE_HEADER.equalsIgnoreCase(name)) {
                return null;
            }
            return super.getHeader(name);
        }

        @Override
        public java.util.Enumeration<String> getHeaders(String name) {
            if (USER_ID_HEADER.equalsIgnoreCase(name) || USER_ROLE_HEADER.equalsIgnoreCase(name)) {
                return Collections.emptyEnumeration();
            }
            return super.getHeaders(name);
        }

        @Override
        public java.util.Enumeration<String> getHeaderNames() {
            Set<String> names = new LinkedHashSet<>();
            java.util.Enumeration<String> original = super.getHeaderNames();
            while (original.hasMoreElements()) {
                String name = original.nextElement();
                if (!USER_ID_HEADER.equalsIgnoreCase(name) && !USER_ROLE_HEADER.equalsIgnoreCase(name)) {
                    names.add(name);
                }
            }
            return Collections.enumeration(names);
        }
    }

    /** Подставляет claims из JWT и скрывает клиентские заголовки. */
    private static final class IdentityHeaderRequestWrapper extends HttpServletRequestWrapper {

        private final String userId;
        private final String role;

        IdentityHeaderRequestWrapper(HttpServletRequest request, JwtClaims claims) {
            super(request);
            this.userId = claims.userId().toString();
            this.role = claims.role().name();
        }

        @Override
        public String getHeader(String name) {
            if (USER_ID_HEADER.equalsIgnoreCase(name)) return userId;
            if (USER_ROLE_HEADER.equalsIgnoreCase(name)) return role;
            return super.getHeader(name);
        }

        @Override
        public java.util.Enumeration<String> getHeaders(String name) {
            if (USER_ID_HEADER.equalsIgnoreCase(name)) return Collections.enumeration(List.of(userId));
            if (USER_ROLE_HEADER.equalsIgnoreCase(name)) return Collections.enumeration(List.of(role));
            return super.getHeaders(name);
        }

        @Override
        public java.util.Enumeration<String> getHeaderNames() {
            Set<String> names = new LinkedHashSet<>();
            java.util.Enumeration<String> original = super.getHeaderNames();
            while (original.hasMoreElements()) {
                String name = original.nextElement();
                if (!USER_ID_HEADER.equalsIgnoreCase(name) && !USER_ROLE_HEADER.equalsIgnoreCase(name)) {
                    names.add(name);
                }
            }
            names.add(USER_ID_HEADER);
            names.add(USER_ROLE_HEADER);
            return Collections.enumeration(names);
        }
    }
}
