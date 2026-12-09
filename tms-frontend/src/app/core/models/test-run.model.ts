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
}

export interface TestRunUpdateRequest {
  name: string;
  description?: string | null;
  environment?: string | null;
  buildVersion?: string | null;
}

/**
 * Ввод формы создания: `projectId` берётся из URL, автора (`createdById`)
 * сервер берёт из токена. `projectId` подставляет `TestRunService`.
 */
export type TestRunCreateInput = Omit<TestRunCreateRequest, 'projectId'>;
