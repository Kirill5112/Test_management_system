package org.learn.exception;

import org.learn.enums.ErrorCode;
import org.springframework.http.HttpStatus;

/** 403: недостаточно прав на действие. */
public class ForbiddenException extends ApiException {
    public ForbiddenException(String message) {
        super(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED.getCode(), message);
    }
}
