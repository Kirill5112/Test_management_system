package org.learn.apiGateway.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.learn.apiGateway.security.JwtAuthFilter;
import org.learn.apiGateway.security.RestAuthenticationEntryPoint;
import org.learn.security.JwtTokenCodec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http,
                                                   JwtTokenCodec jwtTokenCodec,
                                                   ObjectMapper objectMapper) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers(
                                "/api/repository/auth/login",
                                "/api/repository/auth/register",
                                "/actuator/health",
                                "/error")
                        .permitAll()
                        .requestMatchers("/actuator/**").denyAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll())
                .exceptionHandling(e -> e.authenticationEntryPoint(
                        new RestAuthenticationEntryPoint(objectMapper)))
                .addFilterBefore(new JwtAuthFilter(jwtTokenCodec, objectMapper),
                        UsernamePasswordAuthenticationFilter.class)
                .build();
    }
}
