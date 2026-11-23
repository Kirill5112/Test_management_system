import { createSelector } from '@ngrx/store';
import { testRunFeature } from './test-run.reducer';
import { selectAllTestRuns } from './test-run.reducer';

export const selectTestRunLoading  = testRunFeature.selectLoading;
export const selectTestRunSaving   = testRunFeature.selectSaving;
export const selectTestRunError    = testRunFeature.selectError;
export const selectTestRunTotal    = testRunFeature.selectTotalElements;
export const selectTestRunSelectedId = testRunFeature.selectSelectedId;

export const selectSelectedTestRun = createSelector(
  selectAllTestRuns,
  testRunFeature.selectSelectedId,
  (runs, id) => (id ? runs.find(r => r.id === id) ?? null : null),
);
