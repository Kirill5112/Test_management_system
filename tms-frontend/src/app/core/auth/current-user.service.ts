import { Injectable, computed, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { UserRole } from '../models/user.model';

/**
 * Единственное место, откуда фронт узнаёт «кто я».
 *
 * Обёртка над `AuthService`: id/роль берутся из профиля, полученного логином
 * (или из снимка в `localStorage` при гидрации). Интерфейс для остального
 * приложения стабилен с волны 0.
 */
@Injectable({ providedIn: 'root' })
export class CurrentUserService {
  private readonly auth = inject(AuthService);

  /** Id текущего пользователя; пустая строка, если не залогинен. */
  readonly userId = computed(() => this.auth.user()?.id ?? '');

  isAuthenticated(): boolean {
    return this.auth.isAuthenticated();
  }

  /** Глобальная роль (`ADMIN` управляет `/users`, в правах проекта не участвует). */
  globalRole(): UserRole | null {
    return this.auth.globalRole();
  }
}
