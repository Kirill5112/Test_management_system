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
}

export interface TestResultUpdateRequest {
  status: TestResultStatus;
  comment?: string | null;
  actualResult?: string | null;
  durationMs?: number | null;
}

/**
 * Ввод формы результата: `testRunId` берётся из URL и подставляется сервисом,
 * исполнитель (`executedById`) — текущий пользователь, его ставит сервер из JWT.
 */
export type TestResultCreateInput = Omit<TestResultCreateRequest, 'testRunId'>;

/** Update: исполнитель (`executedById`) проставляется сервером. */
export type TestResultUpdateInput = TestResultUpdateRequest;
