import { createSelector } from '@ngrx/store';
import { selectAllTestCases, testCaseFeature } from './test-case.reducer';

export { selectAllTestCases };

export const selectTestCasesLoading = testCaseFeature.selectLoading;
export const selectTestCasesSaving = testCaseFeature.selectSaving;
export const selectTestCasesError = testCaseFeature.selectError;
export const selectTestCasesTotal = testCaseFeature.selectTotalElements;
export const selectTestCasesPage = testCaseFeature.selectPage;
export const selectTestCasesSize = testCaseFeature.selectSize;
export const selectTestCasesSuiteId = testCaseFeature.selectSuiteId;
export const selectTestCasesProjectId = testCaseFeature.selectProjectId;
export const selectSelectedTestCaseId = testCaseFeature.selectSelectedId;

export const selectSelectedTestCase = createSelector(
  selectAllTestCases,
  selectSelectedTestCaseId,
  (cases, id) => (id ? cases.find(c => c.id === id) ?? null : null),
);
