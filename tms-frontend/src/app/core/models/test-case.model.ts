export type TestCasePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TestCaseType = 'MANUAL' | 'AUTOMATED';
export type TestCaseStatus = 'DRAFT' | 'ACTIVE' | 'DEPRECATED';

export const TEST_CASE_PRIORITIES: TestCasePriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const TEST_CASE_TYPES: TestCaseType[] = ['MANUAL', 'AUTOMATED'];
export const TEST_CASE_STATUSES: TestCaseStatus[] = ['DRAFT', 'ACTIVE', 'DEPRECATED'];

/** Шаг кейса лежит в JSONB; порядок проставляет клиент (`index + 1`). */
export interface TestCaseStep {
  order: number | null;
  action: string;
  expected: string;
}

export interface TestCase {
  id: string;
  suiteId: string;
  title: string;
  description: string | null;
  preconditions: string | null;
  steps: TestCaseStep[] | null;
  expectedResult: string | null;
  priority: TestCasePriority;
  type: TestCaseType;
  status: TestCaseStatus;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestCaseCreateRequest {
  suiteId: string;
  title: string;
  description?: string | null;
  preconditions?: string | null;
  steps?: TestCaseStep[] | null;
  expectedResult?: string | null;
  priority: TestCasePriority;
  type: TestCaseType;
  status?: TestCaseStatus;
  createdById?: string | null;
}

/** Ввод формы создания: `suiteId` из контекста, `createdById` из `CurrentUserService`. */
export type TestCaseCreateInput = Omit<TestCaseCreateRequest, 'suiteId' | 'createdById'>;

/** Update без `suiteId` и `createdById` — перемещение только через PATCH /{id}/suite. */
export interface TestCaseUpdateRequest {
  title: string;
  description?: string | null;
  preconditions?: string | null;
  steps?: TestCaseStep[] | null;
  expectedResult?: string | null;
  priority: TestCasePriority;
  type: TestCaseType;
  status: TestCaseStatus;
}
