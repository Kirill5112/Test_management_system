import { createFeatureSelector, createSelector } from '@ngrx/store';
import { testResultsAdapter, TestResultsState } from './test-result.reducer';

export const selectTestResultsState = createFeatureSelector<TestResultsState>('testResults');

export const { selectAll: selectAllTestResults } =
  testResultsAdapter.getSelectors(selectTestResultsState);

export const selectTestResultsLoading = createSelector(selectTestResultsState, (s) => s.loading);
export const selectTestResultsSaving = createSelector(selectTestResultsState, (s) => s.saving);
export const selectTestResultsError = createSelector(selectTestResultsState, (s) => s.error);
export const selectTestResultsTotal = createSelector(
  selectTestResultsState,
  (s) => s.totalElements,
);
export const selectTestResultsPage = createSelector(selectTestResultsState, (s) => s.page);
export const selectTestResultsSize = createSelector(selectTestResultsState, (s) => s.size);
export const selectTestResultsTestRunId = createSelector(
  selectTestResultsState,
  (s) => s.testRunId,
);
