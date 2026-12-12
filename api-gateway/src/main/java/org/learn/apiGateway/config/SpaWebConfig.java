package org.learn.apiGateway.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

/**
 * Раздаёт Angular-статику из {@code classpath:/static/} и делает SPA-fallback:
 * любой неизвестный путь без расширения отдаёт {@code index.html}, чтобы
 * path-routing Angular работал при прямом заходе и F5.
 *
 * <p>{@code /api/**} и {@code /actuator/**} не подменяются — их обрабатывает
 * Spring Cloud Gateway и actuator соответственно. Несуществующий файл с
 * расширением (например {@code /assets/missing.png}) даёт честный 404.
 */
@Configuration
public class SpaWebConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String path, Resource location) throws IOException {
                        Resource requested = location.createRelative(path);
                        if (requested.exists() && requested.isReadable()) {
                            return requested;
                        }
                        if (path.startsWith("api/") || path.startsWith("actuator/")) {
                            return null; // API/actuator не подменяем
                        }
                        if (path.contains(".")) {
                            return null; // честный 404 для несуществующего файла
                        }
                        return new ClassPathResource("static/index.html");
                    }
                });
    }
}
