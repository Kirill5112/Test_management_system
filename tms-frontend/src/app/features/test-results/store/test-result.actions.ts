import { createActionGroup, props } from '@ngrx/store';
import {
  TestResult, TestResultCreateInput, TestResultStatus, TestResultUpdateInput,
} from '../../../core/models/test-result.model';
import { SpringPage } from '../../../core/models/page.model';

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
    'Load Many Success': props<{ page: SpringPage<TestResult> }>(),
    'Load Many Failure': props<{ error: string }>(),

    'Create': props<{ testRunId: string; request: TestResultCreateInput }>(),
    'Create Success': props<{ result: TestResult }>(),
    'Create Failure': props<{ error: string }>(),

    'Update': props<{ id: string; request: TestResultUpdateInput }>(),
    'Update Success': props<{ result: TestResult }>(),
    'Update Failure': props<{ error: string }>(),

    'Delete': props<{ id: string }>(),
    'Delete Success': props<{ id: string }>(),
    'Delete Failure': props<{ error: string }>(),
  },
});
