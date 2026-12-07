package org.learn.security;

import org.learn.exception.UnauthorizedException;
import org.learn.enums.ErrorCode;

/**
 * Хранит {@link CurrentUser} в {@link ThreadLocal}.
 * Заполняется {@link CurrentUserFilter} при входе HTTP-запроса.
 * Сбрасывается в {@code finally}.
 */
public final class CurrentUserHolder {
    private static final ThreadLocal<CurrentUser> HOLDER = new ThreadLocal<>();

    private CurrentUserHolder() {}

    public static void set(CurrentUser user) {
        HOLDER.set(user);
    }

    public static CurrentUser get() {
        return HOLDER.get();
    }

    public static CurrentUser require() {
        CurrentUser u = HOLDER.get();
        if (u == null) {
            throw new UnauthorizedException(
                    ErrorCode.UNAUTHORIZED, "Authentication required");
        }
        return u;
    }

    public static void clear() {
        HOLDER.remove();
    }
}
