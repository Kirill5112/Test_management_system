import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createReducer, on } from '@ngrx/store';
import { TestResult } from '../../../core/models/test-result.model';
import { TestResultActions } from './test-result.actions';

export interface TestResultsState extends EntityState<TestResult> {
  testRunId: string | null;
  totalElements: number;
  page: number;
  size: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

export const testResultsAdapter = createEntityAdapter<TestResult>({
  sortComparer: (a, b) => b.createdAt.localeCompare(a.createdAt),
});

const initialState: TestResultsState = testResultsAdapter.getInitialState({
  testRunId: null,
  totalElements: 0,
  page: 0,
  size: 20,
  loading: false,
  saving: false,
  error: null,
});

export const testResultsReducer = createReducer(
  initialState,

  on(TestResultActions.loadMany, (s, { testRunId, page, size }) => ({
    ...s,
    testRunId,
    page,
    size,
    loading: true,
    error: null,
  })),
  on(TestResultActions.loadManySuccess, (s, { page }) =>
    testResultsAdapter.setAll(page.content, {
      ...s,
      totalElements: page.totalElements,
      page: page.number,
      size: page.size,
      loading: false,
    })),
  on(TestResultActions.loadManyFailure, (s, { error }) => ({
    ...s,
    loading: false,
    error,
  })),

  on(TestResultActions.create, TestResultActions.update, TestResultActions.delete, (s) => ({
    ...s,
    saving: true,
    error: null,
  })),
  on(TestResultActions.createSuccess, (s, { result }) =>
    testResultsAdapter.upsertOne(result, {
      ...s,
      saving: false,
      totalElements: s.entities[result.id] ? s.totalElements : s.totalElements + 1,
    })),
  on(TestResultActions.updateSuccess, (s, { result }) =>
    testResultsAdapter.updateOne(
      { id: result.id, changes: result },
      { ...s, saving: false },
    )),
  on(TestResultActions.deleteSuccess, (s, { id }) =>
    testResultsAdapter.removeOne(id, {
      ...s,
      saving: false,
      totalElements: s.entities[id] ? s.totalElements - 1 : s.totalElements,
    })),
  on(
    TestResultActions.createFailure,
    TestResultActions.updateFailure,
    TestResultActions.deleteFailure,
    (s, { error }) => ({ ...s, saving: false, error }),
  ),
);
