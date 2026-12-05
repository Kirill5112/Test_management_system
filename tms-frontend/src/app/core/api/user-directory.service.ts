import { Injectable, inject, signal } from '@angular/core';
import { UserService } from './user.service';
import { User } from '../models/user.model';

/**
 * Кэш профилей пользователей по id — обход гэпа Б-3 (`ProjectMemberResponse`
 * и `BugReportResponse` отдают только UUID без username/email).
 *
 * Профили грузятся по одному (`GET /users/{id}`), повторно не дёргаются;
 * отсутствующий/удалённый пользователь запоминается как `null`, чтобы не
 * повторять заведомо неудачный запрос.
 *
 * `displayName` читает signal, поэтому вызов из шаблона или computed
 * перерисовывается, когда профиль подгрузился.
 */
@Injectable({ providedIn: 'root' })
export class UserDirectoryService {
  private readonly userService = inject(UserService);

  private readonly _profiles = signal<Record<string, User | null>>({});
  private readonly pending = new Set<string>();

  readonly profiles = this._profiles.asReadonly();

  get(id: string | null | undefined): User | null {
    if (!id) return null;
    return this._profiles()[id] ?? null;
  }

  /** Подгружает недостающие профили; известные и запрошенные пропускает. */
  resolve(ids: Array<string | null | undefined>): void {
    for (const id of new Set(ids.filter((x): x is string => !!x))) {
      if (id in this._profiles() || this.pending.has(id)) continue;

      this.pending.add(id);
      this.userService.getById(id).subscribe({
        next: (user) => {
          this.pending.delete(id);
          this._profiles.update((map) => ({ ...map, [id]: user }));
        },
        error: () => {
          this.pending.delete(id);
          this._profiles.update((map) => ({ ...map, [id]: null }));
        },
      });
    }
  }

  /** Имя для отображения: «Имя Фамилия», иначе username, иначе сам id. */
  displayName(id: string | null | undefined): string {
    if (!id) return '—';
    const user = this._profiles()[id];
    if (!user) return id;
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return name || user.username;
  }
}
