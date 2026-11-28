import { createActionGroup, props } from '@ngrx/store';
import {
  TestRun, TestRunCreateInput, TestRunStatus, TestRunUpdateRequest,
} from '../../../core/models/test-run.model';
import { PageResponse } from '../../../core/models/page-response.model';

export const TestRunActions = createActionGroup({
  source: 'TestRun',
  events: {
    'Load Many': props<{
      projectId?: string;
      status?: TestRunStatus;
      page: number;
      size: number;
      sort?: string;
    }>(),
    'Load Many Success': props<{ page: PageResponse<TestRun> }>(),
    'Load Many Failure': props<{ error: string }>(),

    'Load One': props<{ id: string }>(),
    'Load One Success': props<{ run: TestRun }>(),
    'Load One Failure': props<{ error: string }>(),

    'Create': props<{ projectId: string; request: TestRunCreateInput }>(),
    'Create Success': props<{ run: TestRun }>(),
    'Create Failure': props<{ error: string }>(),

    'Update': props<{ id: string; request: TestRunUpdateRequest }>(),
    'Update Success': props<{ run: TestRun }>(),
    'Update Failure': props<{ error: string }>(),

    'Start': props<{ id: string }>(),
    'Start Success': props<{ run: TestRun }>(),
    'Start Failure': props<{ error: string }>(),

    'Complete': props<{ id: string }>(),
    'Complete Success': props<{ run: TestRun }>(),
    'Complete Failure': props<{ error: string }>(),

    'Abort': props<{ id: string }>(),
    'Abort Success': props<{ run: TestRun }>(),
    'Abort Failure': props<{ error: string }>(),

    'Delete': props<{ id: string }>(),
    'Delete Success': props<{ id: string }>(),
    'Delete Failure': props<{ error: string }>(),

    'Select': props<{ id: string | null }>(),
  },
});
