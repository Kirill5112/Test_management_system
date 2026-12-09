import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest, StoredAuth } from '../models/auth.model';
import { User, UserRole } from '../models/user.model';

const STORAGE_KEY = 'tms.auth';

/**
 * Состояние аутентификации: токен + профиль пользователя.
 *
 * Гидрация (вариант A, согласовано для MVP): при старте читаем `localStorage`
 * и проверяем `exp` локально, без похода в `/auth/me`. Изменения роли/деактивация
 * на сервере применяются при следующей загрузке приложения или по 401 от сервера.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/repository/auth`;

  private readonly _token = signal<string | null>(null);
  private readonly _user = signal<User | null>(null);

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();

  /**
   * Computed зависит только от сигнала токена: срок проверяется при гидрации
   * и при логине, а истёкший в процессе работы токен отсекает сервер (401).
   */
  readonly isAuthenticated = computed(() => {
    const token = this._token();
    return !!token && !this.isExpired(token);
  });

  constructor() {
    this.hydrate();
  }

  /** `POST /auth/login` → сохраняет токен и профиль. */
  login(input: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.base}/login`, input).pipe(
      tap((response) => this.store(response)),
    );
  }

  /** `POST /auth/register` → сервер сразу возвращает токен (авто-логин). */
  register(input: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.base}/register`, input).pipe(
      tap((response) => this.store(response)),
    );
  }

  /** Очищает сигналы и `localStorage`. */
  logout(): void {
    this._token.set(null);
    this._user.set(null);
    this.storage()?.removeItem(STORAGE_KEY);
  }

  /** Глобальная роль (`ADMIN` вне прав проекта). */
  globalRole(): UserRole | null {
    return this._user()?.role ?? null;
  }

  /** Читает сессию из `localStorage`; протухший или битый токен отбрасывает. */
  hydrate(): void {
    const storage = this.storage();
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return;

    let stored: StoredAuth | null;
    try {
      stored = JSON.parse(raw) as StoredAuth;
    } catch {
      stored = null;
    }

    if (!stored || !stored.token || !stored.user || this.isExpired(stored.token)) {
      storage?.removeItem(STORAGE_KEY);
      return;
    }

    this._token.set(stored.token);
    this._user.set(stored.user);
  }

  private store(response: AuthResponse): void {
    this._token.set(response.token);
    this._user.set(response.user);
    this.storage()?.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: response.token, user: response.user } satisfies StoredAuth),
    );
  }

  private storage(): Storage | null {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      // В SSR/приватном режиме localStorage может бросать при доступе.
      return null;
    }
  }

  /** `true`, если токен битый или `exp` в прошлом. */
  private isExpired(token: string): boolean {
    const exp = this.decodeExpiry(token);
    return exp === null || exp * 1000 <= Date.now();
  }

  /** `exp` (секунды) из payload JWT; `null`, если payload не разбирается. */
  private decodeExpiry(token: string): number | null {
    const payload = token.split('.')[1];
    if (!payload) return null;

    try {
      const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const claims = JSON.parse(atob(padded)) as { exp?: unknown };
      return typeof claims.exp === 'number' ? claims.exp : null;
    } catch {
      return null;
    }
  }
}
