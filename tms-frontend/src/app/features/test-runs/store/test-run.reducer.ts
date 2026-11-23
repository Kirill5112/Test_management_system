import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createFeature, createReducer, on } from '@ngrx/store';
import { TestRunActions } from './test-run.actions';
import {TestRun} from '../../../core/models/test-run.model';

export interface TestRunState extends EntityState<TestRun> {
  selectedId: string | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  totalElements: number;
}

const adapter = createEntityAdapter<TestRun>({
  sortComparer: (a, b) => b.createdAt.localeCompare(a.createdAt),
});

const initialState: TestRunState = adapter.getInitialState({
  selectedId: null,
  loading: false,
  saving: false,
  error: null,
  totalElements: 0,
});

export const testRunFeature = createFeature({
  name: 'testRuns',
  reducer: createReducer(
    initialState,

    on(TestRunActions.loadMany, (s) => ({ ...s, loading: true, error: null })),
    on(TestRunActions.loadManySuccess, (s, { page }) =>
      adapter.setAll(page.content, {
        ...s,
        loading: false,
        totalElements: page.totalElements,
      })),
    on(TestRunActions.loadManyFailure, (s, { error }) => ({
      ...s, loading: false, error,
    })),

    on(TestRunActions.loadOne, TestRunActions.select, (s) => ({
      ...s, loading: true, error: null,
    })),
    on(TestRunActions.loadOneSuccess, (s, { run }) =>
      adapter.upsertOne(run, { ...s, loading: false, selectedId: run.id })),
    on(TestRunActions.loadOneFailure, (s, { error }) => ({
      ...s, loading: false, error,
    })),

    on(TestRunActions.create, TestRunActions.update,
      TestRunActions.start, TestRunActions.complete, TestRunActions.abort,
      (s) => ({ ...s, saving: true, error: null })),

    on(TestRunActions.createSuccess,
      TestRunActions.updateSuccess,
      TestRunActions.startSuccess,
      TestRunActions.completeSuccess,
      TestRunActions.abortSuccess,
      (s, { run }) => adapter.upsertOne(run, { ...s, saving: false })),

    on(TestRunActions.createFailure,
      TestRunActions.updateFailure,
      TestRunActions.startFailure,
      TestRunActions.completeFailure,
      TestRunActions.abortFailure,
      (s, { error }) => ({ ...s, saving: false, error })),

    on(TestRunActions.delete, (s) => ({ ...s, saving: true, error: null })),
    on(TestRunActions.deleteSuccess, (s, { id }) =>
      adapter.removeOne(id, { ...s, saving: false })),
    on(TestRunActions.deleteFailure, (s, { error }) => ({
      ...s, saving: false, error,
    })),
  ),
});

export const {
  selectAll: selectAllTestRuns,
  selectEntities: selectTestRunEntities,
  selectTotal: selectTestRunTotal,
} = adapter.getSelectors(testRunFeature.selectTestRunsState);
