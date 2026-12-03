export interface TestSuite {
  id: string;
  projectId: string;
  parentSuiteId: string | null;
  name: string;
  description: string | null;
  position: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestSuiteCreateRequest {
  projectId: string;
  parentSuiteId?: string | null;
  name: string;
  description?: string | null;
  position?: number | null;
}

/** Ввод формы создания: `projectId` берётся из URL, подставляет `TestSuiteService`. */
export type TestSuiteCreateInput = Omit<TestSuiteCreateRequest, 'projectId'>;

/** Update без `projectId` — проект иммутабелен. */
export interface TestSuiteUpdateRequest {
  parentSuiteId?: string | null;
  name: string;
  description?: string | null;
  position?: number | null;
}
