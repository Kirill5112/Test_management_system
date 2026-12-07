package org.learn.testRepositoryService.service;

import lombok.RequiredArgsConstructor;
import org.learn.enums.ErrorCode;
import org.learn.enums.UserRole;
import org.learn.exception.ConflictException;
import org.learn.exception.UnauthorizedException;
import org.learn.security.CurrentUserHolder;
import org.learn.security.JwtTokenCodec;
import org.learn.testRepositoryService.dto.auth.AuthResponse;
import org.learn.testRepositoryService.dto.auth.LoginRequest;
import org.learn.testRepositoryService.dto.auth.RegisterRequest;
import org.learn.testRepositoryService.dto.user.UserResponse;
import org.learn.testRepositoryService.entity.User;
import org.learn.testRepositoryService.mapper.UserMapper;
import org.learn.testRepositoryService.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class AuthService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenCodec jwtTokenCodec;

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByUsername(request.username())) {
            throw new ConflictException(
                    ErrorCode.USERNAME_ALREADY_EXISTS,
                    "User with username '" + request.username() + "' already exists");
        }
        if (userRepository.existsByEmail(request.email())) {
            throw new ConflictException(
                    ErrorCode.EMAIL_ALREADY_EXISTS,
                    "User with email '" + request.email() + "' already exists");
        }

        User user = new User();
        user.setUsername(request.username());
        user.setEmail(request.email());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFirstName(request.firstName());
        user.setLastName(request.lastName());
        user.setRole(UserRole.TESTER);
        user.setActive(true);

        User saved = userRepository.save(user);
        String token = jwtTokenCodec.issue(saved.getId(), saved.getRole());
        return new AuthResponse(token, userMapper.toResponse(saved));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByUsername(request.username())
                .orElseThrow(() -> new UnauthorizedException(
                        ErrorCode.INVALID_CREDENTIALS, "Invalid username or password"));

        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new UnauthorizedException(
                    ErrorCode.INVALID_CREDENTIALS, "Invalid username or password");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException(
                    ErrorCode.INVALID_CREDENTIALS, "Invalid username or password");
        }

        String token = jwtTokenCodec.issue(user.getId(), user.getRole());
        return new AuthResponse(token, userMapper.toResponse(user));
    }

    @Transactional(readOnly = true)
    public UserResponse me() {
        var currentUser = CurrentUserHolder.require();
        return userMapper.toResponse(
                userRepository.findById(currentUser.id())
                        .orElseThrow(() -> new UnauthorizedException(
                                ErrorCode.UNAUTHORIZED, "User not found"))
        );
    }
}
