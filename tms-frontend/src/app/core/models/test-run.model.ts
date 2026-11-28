export type TestRunStatus = 'CREATED' | 'IN_PROGRESS' | 'COMPLETED' | 'ABORTED';

export const TEST_RUN_STATUSES: TestRunStatus[] = [
  'CREATED', 'IN_PROGRESS', 'COMPLETED', 'ABORTED',
];

export interface TestRun {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  status: TestRunStatus;
  environment: string | null;
  buildVersion: string | null;
  startedAt: string | null;    // ISO-8601 с offset
  finishedAt: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestRunCreateRequest {
  projectId: string;
  name: string;
  description?: string | null;
  environment?: string | null;
  buildVersion?: string | null;
  createdById: string;
}

export interface TestRunUpdateRequest {
  name: string;
  description?: string | null;
  environment?: string | null;
  buildVersion?: string | null;
}

/**
 * Ввод формы создания: `projectId` берётся из URL, `createdById` — из
 * `CurrentUserService`. Оба подставляет `TestRunService`.
 */
export type TestRunCreateInput = Omit<TestRunCreateRequest, 'projectId' | 'createdById'>;
