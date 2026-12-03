import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createFeature, createReducer, on } from '@ngrx/store';
import { TestCase } from '../../../core/models/test-case.model';
import { TestCaseActions } from './test-case.actions';

export interface TestCasesState extends EntityState<TestCase> {
  /** Контекст последней загрузки: набор либо проект целиком. */
  suiteId: string | null;
  projectId: string | null;
  totalElements: number;
  page: number;
  size: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
  selectedId: string | null;
}

const adapter = createEntityAdapter<TestCase>({
  sortComparer: (a, b) => b.createdAt.localeCompare(a.createdAt),
});

const initialState: TestCasesState = adapter.getInitialState({
  suiteId: null,
  projectId: null,
  totalElements: 0,
  page: 0,
  size: 20,
  loading: false,
  saving: false,
  error: null,
  selectedId: null,
});

export const testCaseFeature = createFeature({
  name: 'testCases',
  reducer: createReducer(
    initialState,

    on(TestCaseActions.loadMany, (s, { suiteId, projectId, page, size }) => {
      const nextSuiteId = suiteId ?? null;
      const nextProjectId = projectId ?? null;
      const contextChanged = nextSuiteId !== s.suiteId || nextProjectId !== s.projectId;

      const base: TestCasesState = {
        ...s,
        suiteId: nextSuiteId,
        projectId: nextProjectId,
        page,
        size,
        loading: true,
        error: null,
      };
      // Смена контекста (набор ↔ проект) — список перезаписывается, а не смешивается.
      return contextChanged ? adapter.setAll([], base) : base;
    }),
    on(TestCaseActions.loadManySuccess, (s, { page }) =>
      adapter.setAll(page.content, {
        ...s,
        totalElements: page.totalElements,
        page: page.page,
        size: page.size,
        loading: false,
      })),
    on(TestCaseActions.loadManyFailure, (s, { error }) => ({
      ...s, loading: false, error,
    })),

    on(TestCaseActions.loadOne, (s) => ({ ...s, loading: true, error: null })),
    on(TestCaseActions.loadOneSuccess, (s, { testCase }) =>
      adapter.upsertOne(testCase, { ...s, loading: false, selectedId: testCase.id })),
    on(TestCaseActions.loadOneFailure, (s, { error }) => ({
      ...s, loading: false, error,
    })),

    on(TestCaseActions.create, TestCaseActions.update, TestCaseActions.move,
      TestCaseActions.remove,
      (s) => ({ ...s, saving: true, error: null })),

    on(TestCaseActions.createSuccess, (s, { testCase }) =>
      adapter.upsertOne(testCase, {
        ...s,
        saving: false,
        totalElements: s.entities[testCase.id] ? s.totalElements : s.totalElements + 1,
      })),
    on(TestCaseActions.updateSuccess, (s, { testCase }) =>
      adapter.upsertOne(testCase, { ...s, saving: false })),
    on(TestCaseActions.moveSuccess, (s, { testCase }) => {
      // В режиме набора перемещённый кейс из текущего списка уходит.
      const leftCurrentSuite = s.suiteId !== null && testCase.suiteId !== s.suiteId;
      return leftCurrentSuite
        ? adapter.removeOne(testCase.id, { ...s, saving: false })
        : adapter.upsertOne(testCase, { ...s, saving: false });
    }),
    on(TestCaseActions.removeSuccess, (s, { id }) =>
      adapter.removeOne(id, {
        ...s,
        saving: false,
        totalElements: s.entities[id] ? s.totalElements - 1 : s.totalElements,
      })),

    on(TestCaseActions.createFailure, TestCaseActions.updateFailure,
      TestCaseActions.moveFailure, TestCaseActions.removeFailure,
      (s, { error }) => ({ ...s, saving: false, error })),
  ),
});

export const {
  selectAll: selectAllTestCases,
  selectEntities: selectTestCaseEntities,
} = adapter.getSelectors(testCaseFeature.selectTestCasesState);
