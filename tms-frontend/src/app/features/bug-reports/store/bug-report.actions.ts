import { createActionGroup, props } from '@ngrx/store';
import { PageResponse } from '../../../core/models/page-response.model';
import {
  BugReport, BugReportCreateInput, BugReportUpdateRequest, BugSeverity, BugStatus,
} from '../../../core/models/bug-report.model';

export const BugReportActions = createActionGroup({
  source: 'BugReport',
  events: {
    'Load Many': props<{
      projectId: string;
      status?: BugStatus;
      severity?: BugSeverity;
      assigneeId?: string;
      reporterId?: string;
      page: number;
      size: number;
      sort?: string;
    }>(),
    'Load Many Success': props<{ page: PageResponse<BugReport> }>(),
    'Load Many Failure': props<{ error: string }>(),

    'Load One': props<{ id: string }>(),
    'Load One Success': props<{ bugReport: BugReport }>(),
    'Load One Failure': props<{ error: string }>(),

    'Create': props<{ projectId: string; request: BugReportCreateInput }>(),
    'Create Success': props<{ bugReport: BugReport }>(),
    'Create Failure': props<{ error: string }>(),

    'Update': props<{ id: string; request: BugReportUpdateRequest }>(),
    'Update Success': props<{ bugReport: BugReport }>(),
    'Update Failure': props<{ error: string }>(),

    'Remove': props<{ id: string }>(),
    'Remove Success': props<{ id: string }>(),
    'Remove Failure': props<{ error: string }>(),
  },
});
