package org.learn.exception;

import org.learn.enums.ErrorCode;
import org.springframework.http.HttpStatus;

/** 401: пользователь не аутентифицирован или токен невалиден. */
public class UnauthorizedException extends ApiException {
    public UnauthorizedException(ErrorCode code, String message) {
        super(HttpStatus.UNAUTHORIZED, code.getCode(), message);
    }
}
