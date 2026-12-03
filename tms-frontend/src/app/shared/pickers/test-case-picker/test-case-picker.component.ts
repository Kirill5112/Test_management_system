import {
  Component, OnInit, forwardRef, inject, input, signal, computed,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TestCaseService } from '../../../core/api/test-case.service';
import { TestSuiteService } from '../../../core/api/test-suite.service';
import { TestCase } from '../../../core/models/test-case.model';
import { TestSuite } from '../../../core/models/test-suite.model';

/**
 * Пикер тест-кейса (CVA). Ограничен проектом: грузит кейсы проекта одним
 * запросом (`?projectId=`, Б-4) и фильтрует локально по `title`.
 * `excludedTestCaseIds` — уже добавленные в прогон кейсы (UX-подсказка;
 * окончательная защита — `TEST_RESULT_ALREADY_EXISTS` на сервере).
 */
@Component({
  selector: 'app-test-case-picker',
  standalone: true,
  imports: [MatFormFieldModule, MatSelectModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TestCasePickerComponent),
      multi: true,
    },
  ],
  template: `
    <div class="case-picker">
      <input
        class="picker-filter"
        type="text"
        placeholder="Поиск по названию кейса"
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
          @for (testCase of filteredCases(); track testCase.id) {
            <mat-option [value]="testCase.id" [disabled]="isExcluded(testCase.id)">
              {{ testCase.title }}
              <span class="meta">{{ suiteName(testCase.suiteId) }} · {{ testCase.priority }}</span>
            </mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
  `,
  styles: [`
    .case-picker { display: flex; flex-direction: column; gap: 4px; }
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
export class TestCasePickerComponent implements OnInit, ControlValueAccessor {
  private readonly caseService = inject(TestCaseService);
  private readonly suiteService = inject(TestSuiteService);

  readonly projectId = input.required<string>();
  readonly label = input('Test case');
  readonly excludedTestCaseIds = input<string[]>([]);

  readonly loading = signal(false);
  readonly disabled = signal(false);
  readonly cases = signal<TestCase[]>([]);
  readonly suites = signal<TestSuite[]>([]);
  readonly search = signal('');
  readonly value = signal<string | null>(null);

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  readonly filteredCases = computed(() => {
    const q = this.search().trim().toLowerCase();
    const all = this.cases();
    if (!q) return all;
    return all.filter(c => c.title.toLowerCase().includes(q));
  });

  ngOnInit(): void {
    const projectId = this.projectId();
    this.loading.set(true);

    // Один запрос на кейсы проекта (Б-4) + один на наборы для подписи.
    this.caseService.list({ projectId, size: 200 }).subscribe({
      next: page => {
        this.cases.set(page.content);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });

    this.suiteService.list({ projectId, size: 200 }).subscribe({
      next: page => this.suites.set(page.content),
      error: () => this.suites.set([]),
    });
  }

  suiteName(suiteId: string): string {
    return this.suites().find(s => s.id === suiteId)?.name ?? '—';
  }

  isExcluded(caseId: string): boolean {
    return this.excludedTestCaseIds().includes(caseId);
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
