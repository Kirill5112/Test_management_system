import {
  Component, OnInit, computed, forwardRef, inject, input, signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { ProjectMemberService } from '../../../core/api/project-member.service';
import { UserDirectoryService } from '../../../core/api/user-directory.service';
import { ProjectMember } from '../../../core/models/project-member.model';

/**
 * Пикер участника проекта (CVA). Значение — `userId` или `null`.
 *
 * Список ограничен участниками открытого проекта (`GET /project-members?projectId=`,
 * Б-1 закрыт). С 05.12.2026 сервер проверяет то же правило при создании/правке
 * бага: чужой пользователь → `400 BUG_ASSIGNEE_NOT_PROJECT_MEMBER`. Имена
 * подставляет `UserDirectoryService` (обход Б-3). Фильтр локальный: поиска по
 * участникам на сервере нет.
 */
@Component({
  selector: 'app-project-member-picker',
  standalone: true,
  imports: [MatFormFieldModule, MatSelectModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ProjectMemberPickerComponent),
      multi: true,
    },
  ],
  template: `
    <div class="member-picker">
      <input
        class="picker-filter"
        type="text"
        placeholder="Поиск по имени или username"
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
          @for (member of filteredMembers(); track member.userId) {
            <mat-option [value]="member.userId">
              {{ directory.displayName(member.userId) }}
              <span class="meta">{{ member.roleInProject }}</span>
            </mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
  `,
  styles: [`
    .member-picker { display: flex; flex-direction: column; gap: 4px; }
    .picker-filter {
      padding: 6px 10px;
      border: 1px solid rgba(0, 0, 0, 0.24);
      border-radius: 4px;
      font: inherit;
    }
    .picker-select { width: 100%; }
    .meta { margin-left: 8px; font-size: 12px; color: rgba(0, 0, 0, 0.54); }
  `],
})
export class ProjectMemberPickerComponent implements OnInit, ControlValueAccessor {
  private readonly memberService = inject(ProjectMemberService);
  readonly directory = inject(UserDirectoryService);

  readonly projectId = input.required<string>();
  readonly label = input('Assignee');

  readonly loading = signal(false);
  readonly disabled = signal(false);
  readonly members = signal<ProjectMember[]>([]);
  readonly search = signal('');
  readonly value = signal<string | null>(null);

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  readonly filteredMembers = computed(() => {
    const q = this.search().trim().toLowerCase();
    const all = this.members();
    if (!q) return all;
    return all.filter(m =>
      this.directory.displayName(m.userId).toLowerCase().includes(q) ||
      (this.directory.get(m.userId)?.username ?? '').toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    const projectId = this.projectId();
    // Без контекста проекта список участников не запрашиваем: без projectId
    // бэкенд вернул бы участников всех проектов.
    if (!projectId) {
      this.members.set([]);
      return;
    }

    this.loading.set(true);
    // До пагинации списка участников: size:100, фильтр по имени — локальный.
    this.memberService.list({ projectId, size: 100 }).subscribe({
      next: page => {
        const content = page.content;
        this.members.set(content);
        this.loading.set(false);
        this.directory.resolve(content.map(m => m.userId));
      },
      error: () => this.loading.set(false),
    });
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
    if (value) this.directory.resolve([value]);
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
