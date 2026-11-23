import { createActionGroup, props } from '@ngrx/store';
import {
  TestResult, TestResultCreateRequest, TestResultStatus, TestResultUpdateRequest,
} from '../../../core/models/test-result.model';
import {PageResponse} from '../../../core/models/page.model';

export const TestResultActions = createActionGroup({
  source: 'TestResult',
  events: {
    'Load Many': props<{
      testRunId: string;
      status?: TestResultStatus;
      page: number;
      size: number;
      sort?: string;
    }>(),
    'Load Many Success': props<{ page: PageResponse<TestResult> }>(),
    'Load Many Failure': props<{ error: string }>(),

    'Create': props<{ request: TestResultCreateRequest }>(),
    'Create Success': props<{ result: TestResult }>(),
    'Create Failure': props<{ error: string }>(),

    'Update': props<{ id: string; request: TestResultUpdateRequest }>(),
    'Update Success': props<{ result: TestResult }>(),
    'Update Failure': props<{ error: string }>(),

    'Delete': props<{ id: string }>(),
    'Delete Success': props<{ id: string }>(),
    'Delete Failure': props<{ error: string }>(),
  },
});
