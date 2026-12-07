package org.learn.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.learn.enums.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.util.UUID;

/**
 * Считает {@code X-User-Id} и {@code X-User-Role} из HTTP-запроса,
 * заполняет {@link CurrentUserHolder} и сбрасывает в {@code finally}.
 *
 * <p>Пропускает {@code /actuator/**} — healthcheck-эндпоинты вызываются
 * без заголовков, и валидировать нечего.
 */
public class CurrentUserFilter implements jakarta.servlet.Filter {

    private static final Logger log = LoggerFactory.getLogger(CurrentUserFilter.class);

    @Override
    public void doFilter(jakarta.servlet.ServletRequest servletRequest,
                         jakarta.servlet.ServletResponse servletResponse,
                         FilterChain chain)
            throws IOException, ServletException {

        HttpServletRequest req = (HttpServletRequest) servletRequest;
        HttpServletResponse resp = (HttpServletResponse) servletResponse;

        String uri = req.getRequestURI();
        // healthcheck без заголовков — не блокируем
        if (uri.startsWith("/actuator/")) {
            chain.doFilter(req, resp);
            return;
        }

        String userIdHeader = req.getHeader("X-User-Id");
        String roleHeader = req.getHeader("X-User-Role");

        if (userIdHeader != null && roleHeader != null) {
            try {
                UUID userId = UUID.fromString(userIdHeader.trim());
                UserRole role = UserRole.valueOf(roleHeader.trim());
                CurrentUserHolder.set(new CurrentUser(userId, role));
            } catch (IllegalArgumentException ex) {
                // Некорректный UUID или роль — не ставим holder.
                // Домен вернёт 401 через CurrentUserHolder.require().
                log.warn("Invalid X-User-Id or X-User-Role: userId={}, role={}", userIdHeader, roleHeader);
            }
        }

        try {
            chain.doFilter(req, resp);
        } finally {
            CurrentUserHolder.clear();
        }
    }
}
