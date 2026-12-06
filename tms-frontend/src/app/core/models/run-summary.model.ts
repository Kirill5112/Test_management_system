/**
 * Агрегированная статистика результатов прогона — ответ
 * `GET /api/execution/test-results/summary?testRunId=` (гэп Б-15 закрыт).
 *
 * `total` включает все четыре статуса:
 * `total = passed + failed + blocked + skipped`.
 */
export interface RunSummary {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  skipped: number;
}

export const EMPTY_RUN_SUMMARY: RunSummary = {
  total: 0,
  passed: 0,
  failed: 0,
  blocked: 0,
  skipped: 0,
};
