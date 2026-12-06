import { Injectable, inject, signal } from '@angular/core';
import { TestCaseService } from './test-case.service';
import { TestCase } from '../models/test-case.model';

/**
 * Кэш кейсов по id: `TestResultResponse` отдаёт только `testCaseId`, а
 * `BugReportResponse` — только `testResultId`. Чтобы не показывать сырые UUID,
 * названия кейсов подгружаются по одному (`GET /test-cases/{id}`) и
 * запоминаются; отсутствующий кейс запоминается как `null`, чтобы не
 * повторять заведомо неудачный запрос.
 *
 * `title` читает signal, поэтому вызов из шаблона перерисовывается,
 * когда кейс подгрузился.
 */
@Injectable({ providedIn: 'root' })
export class TestCaseDirectoryService {
  private readonly testCaseService = inject(TestCaseService);

  private readonly _cases = signal<Record<string, TestCase | null>>({});
  private readonly pending = new Set<string>();

  get(id: string | null | undefined): TestCase | null {
    if (!id) return null;
    return this._cases()[id] ?? null;
  }

  /** Подгружает недостающие кейсы; известные и запрошенные пропускает. */
  resolve(ids: Array<string | null | undefined>): void {
    for (const id of new Set(ids.filter((x): x is string => !!x))) {
      if (id in this._cases() || this.pending.has(id)) continue;

      this.pending.add(id);
      this.testCaseService.getById(id).subscribe({
        next: (testCase) => {
          this.pending.delete(id);
          this._cases.update((map) => ({ ...map, [id]: testCase }));
        },
        error: () => {
          this.pending.delete(id);
          this._cases.update((map) => ({ ...map, [id]: null }));
        },
      });
    }
  }

  /** Название кейса, иначе сам id (кейс удалён или ещё грузится). */
  title(id: string | null | undefined): string {
    if (!id) return '—';
    return this._cases()[id]?.title ?? id;
  }
}
