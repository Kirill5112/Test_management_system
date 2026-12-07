package org.learn.testExecutionService.config;

import feign.RequestInterceptor;
import org.learn.security.CurrentUser;
import org.learn.security.CurrentUserHolder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Автоматически добавляет {@code X-User-Id} и {@code X-User-Role} в каждый
 * Feign-запрос, если текущий поток принадлежит HTTP-запросу.
 */
@Configuration
public class FeignConfig {

    @Bean
    public RequestInterceptor currentUserRelay() {
        return template -> {
            CurrentUser user = CurrentUserHolder.get();
            if (user != null) {
                template.header("X-User-Id", user.id().toString());
                template.header("X-User-Role", user.role().name());
            }
        };
    }
}
