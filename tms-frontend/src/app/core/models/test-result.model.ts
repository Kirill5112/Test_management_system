export type TestResultStatus = 'PASSED' | 'FAILED' | 'BLOCKED' | 'SKIPPED';

export const TEST_RESULT_STATUSES: TestResultStatus[] = [
  'PASSED', 'FAILED', 'BLOCKED', 'SKIPPED',
];

export interface TestResult {
  id: string;
  testRunId: string;
  testCaseId: string;
  status: TestResultStatus;
  comment: string | null;
  actualResult: string | null;
  durationMs: number | null;
  executedById: string | null;
  executedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestResultCreateRequest {
  testRunId: string;
  testCaseId: string;
  status: TestResultStatus;
  comment?: string | null;
  actualResult?: string | null;
  durationMs?: number | null;
  executedById?: string | null;
}

export interface TestResultUpdateRequest {
  status: TestResultStatus;
  comment?: string | null;
  actualResult?: string | null;
  durationMs?: number | null;
  executedById?: string | null;
}

/**
 * Ввод формы результата: `testRunId` берётся из URL, `executedById` — из
 * `CurrentUserService`. Оба подставляет `TestResultService`.
 */
export type TestResultCreateInput = Omit<TestResultCreateRequest, 'testRunId' | 'executedById'>;

/** Update: `executedById` проставляет сервис, поля формы его не содержат. */
export type TestResultUpdateInput = Omit<TestResultUpdateRequest, 'executedById'>;
