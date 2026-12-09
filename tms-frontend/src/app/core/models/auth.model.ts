import { User } from './user.model';

/** `POST /api/repository/auth/login`. */
export interface LoginRequest {
  username: string;
  password: string;
}

/**
 * `POST /api/repository/auth/register`. Сервер ставит роль `TESTER` и `active=true`,
 * поэтому роль в запрос не входит.
 */
export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  firstName?: string | null;
  lastName?: string | null;
}

/** Ответ `login`/`register`: токен сразу — авто-логин после регистрации. */
export interface AuthResponse {
  token: string;
  user: User;
}

/** Снимок сессии в `localStorage['tms.auth']`. */
export interface StoredAuth {
  token: string;
  user: User;
}
