import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { UserRole } from '../models/user.model';

/**
 * Единственное место, откуда фронт узнаёт «кто я».
 *
 * До волны 5 пользователь — константа `environment.devUserId`.
 * После подключения JWT меняется только реализация (claims), интерфейс стабилен.
 */
@Injectable({ providedIn: 'root' })
export class CurrentUserService {
  readonly userId = signal<string>(environment.devUserId);

  /** Заглушка: авторизации ещё нет. */
  isAuthenticated(): boolean {
    return true;
  }

  /** Заглушка: глобальная роль появится вместе с JWT, `ADMIN` вне MVP. */
  globalRole(): UserRole | null {
    return null;
  }
}
