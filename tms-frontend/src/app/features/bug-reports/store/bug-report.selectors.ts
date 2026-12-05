import { createSelector } from '@ngrx/store';
import { selectAllBugReports, bugReportFeature } from './bug-report.reducer';

export { selectAllBugReports };

export const selectBugReportsLoading = bugReportFeature.selectLoading;
export const selectBugReportsSaving = bugReportFeature.selectSaving;
export const selectBugReportsError = bugReportFeature.selectError;
export const selectBugReportsTotal = bugReportFeature.selectTotalElements;
export const selectBugReportsPage = bugReportFeature.selectPage;
export const selectBugReportsSize = bugReportFeature.selectSize;
export const selectBugReportsFilters = bugReportFeature.selectFilters;
export const selectBugReportsProjectId = bugReportFeature.selectProjectId;
export const selectSelectedBugReportId = bugReportFeature.selectSelectedId;

export const selectSelectedBugReport = createSelector(
  selectAllBugReports,
  selectSelectedBugReportId,
  (bugs, id) => (id ? bugs.find(b => b.id === id) ?? null : null),
);
