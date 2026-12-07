package org.learn.testRepositoryService.config;

import org.learn.security.JwtTokenCodec;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(JwtProperties.class)
public class JwtConfig {

    @Bean
    public JwtTokenCodec jwtTokenCodec(JwtProperties props) {
        return new JwtTokenCodec(props.secret(), props.ttl());
    }
}
