import {
  Component, OnInit, forwardRef, inject, input, signal, computed,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { UserService } from '../../../core/api/user.service';
import { User } from '../../../core/models/user.model';

/**
 * Пикер пользователя (CVA). Грузит пользователей один раз (`size:100`) и
 * фильтрует локально. `excludedUserIds` — ID, которые нельзя выбрать (напр.
 * уже участники проекта). Значение — `userId` или `null`.
 */
@Component({
  selector: 'app-user-picker',
  standalone: true,
  imports: [MatFormFieldModule, MatSelectModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UserPickerComponent),
      multi: true,
    },
  ],
  template: `
    <div class="user-picker">
      <input
        class="picker-filter"
        type="text"
        placeholder="Поиск по username, имени или email"
        [value]="search()"
        [disabled]="disabled() || loading()"
        (input)="onSearch($event)" />

      <mat-form-field class="picker-select">
        <mat-label>{{ label() }}</mat-label>
        <mat-select
          [value]="value()"
          [disabled]="disabled() || loading()"
          (selectionChange)="onSelectionChange($event.value)">
          @if (loading()) {
            <mat-option [value]="null" [disabled]="true">Loading…</mat-option>
          }
          <mat-option [value]="null" [disabled]="false">— not selected —</mat-option>
          @for (user of filteredUsers(); track user.id) {
            <mat-option [value]="user.id" [disabled]="isExcluded(user.id)">
              {{ displayName(user) }} <span class="username">&#64;{{ user.username }}</span>
            </mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
  `,
  styles: [`
    .user-picker { display: flex; flex-direction: column; gap: 4px; }
    .picker-filter {
      padding: 6px 10px;
      border: 1px solid rgba(0, 0, 0, 0.24);
      border-radius: 4px;
      font: inherit;
    }
    .picker-select { width: 100%; }
    .username { margin-left: 8px; font-size: 12px; color: rgba(0, 0, 0, 0.54); }
  `],
})
export class UserPickerComponent implements OnInit, ControlValueAccessor {
  private readonly userService = inject(UserService);

  readonly label = input('User');
  readonly excludedUserIds = input<string[]>([]);

  readonly loading = signal(false);
  readonly disabled = signal(false);
  readonly users = signal<User[]>([]);
  readonly search = signal('');
  readonly value = signal<string | null>(null);

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  readonly filteredUsers = computed(() => {
    const q = this.search().trim().toLowerCase();
    const all = this.users();
    if (!q) return all;
    return all.filter(u =>
      u.username.toLowerCase().includes(q) ||
      (u.firstName ?? '').toLowerCase().includes(q) ||
      (u.lastName ?? '').toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    this.loading.set(true);
    // Бэкенд не поддерживает поиск/фильтр (Б-2) — грузим один раз, фильтруем локально.
    this.userService.list({ page: 0, size: 100, sort: 'username,asc' }).subscribe({
      next: page => {
        this.users.set(page.content);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  isExcluded(userId: string): boolean {
    return this.excludedUserIds().includes(userId);
  }

  displayName(u: User): string {
    const name = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
    return name || u.username;
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onSelectionChange(value: string | null): void {
    this.value.set(value);
    this.onChange(value);
    this.onTouched();
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? null);
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }
}
