import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createFeature, createReducer, on } from '@ngrx/store';
import { TestSuite } from '../../../core/models/test-suite.model';
import { TestSuiteActions } from './test-suite.actions';

export interface TestSuitesState extends EntityState<TestSuite> {
  projectId: string | null;
  totalElements: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const adapter = createEntityAdapter<TestSuite>({
  sortComparer: (a, b) =>
    (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name),
});

const initialState: TestSuitesState = adapter.getInitialState({
  projectId: null,
  totalElements: 0,
  loading: false,
  saving: false,
  error: null,
});

export const testSuiteFeature = createFeature({
  name: 'testSuites',
  reducer: createReducer(
    initialState,

    on(TestSuiteActions.loadMany, (s, { projectId }) => ({
      ...s,
      projectId,
      loading: true,
      error: null,
    })),
    on(TestSuiteActions.loadManySuccess, (s, { page }) =>
      adapter.setAll(page.content, {
        ...s,
        totalElements: page.totalElements,
        loading: false,
      })),
    on(TestSuiteActions.loadManyFailure, (s, { error }) => ({
      ...s, loading: false, error,
    })),

    on(TestSuiteActions.create, TestSuiteActions.update, TestSuiteActions.remove,
      (s) => ({ ...s, saving: true, error: null })),

    on(TestSuiteActions.createSuccess, TestSuiteActions.updateSuccess, (s, { suite }) =>
      adapter.upsertOne(suite, { ...s, saving: false })),
    on(TestSuiteActions.removeSuccess, (s, { id }) =>
      adapter.removeOne(id, { ...s, saving: false })),

    on(TestSuiteActions.createFailure, TestSuiteActions.updateFailure,
      TestSuiteActions.removeFailure,
      (s, { error }) => ({ ...s, saving: false, error })),
  ),
});

export const {
  selectAll: selectAllTestSuites,
  selectEntities: selectTestSuiteEntities,
} = adapter.getSelectors(testSuiteFeature.selectTestSuitesState);
