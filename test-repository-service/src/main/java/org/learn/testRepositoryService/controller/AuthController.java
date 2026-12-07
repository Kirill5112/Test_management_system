package org.learn.testRepositoryService.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.learn.testRepositoryService.dto.auth.AuthResponse;
import org.learn.testRepositoryService.dto.auth.LoginRequest;
import org.learn.testRepositoryService.dto.auth.RegisterRequest;
import org.learn.testRepositoryService.dto.user.UserResponse;
import org.learn.testRepositoryService.service.AuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest request,
            UriComponentsBuilder uriBuilder) {
        AuthResponse response = authService.register(request);
        URI location = uriBuilder.path("/users/{id}").buildAndExpand(response.user().getId()).toUri();
        return ResponseEntity.created(location).body(response);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @GetMapping("/me")
    public UserResponse me() {
        return authService.me();
    }
}
