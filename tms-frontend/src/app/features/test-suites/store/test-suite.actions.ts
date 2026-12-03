import { createActionGroup, props } from '@ngrx/store';
import { PageResponse } from '../../../core/models/page-response.model';
import {
  TestSuite, TestSuiteCreateInput, TestSuiteUpdateRequest,
} from '../../../core/models/test-suite.model';

export const TestSuiteActions = createActionGroup({
  source: 'TestSuite',
  events: {
    'Load Many': props<{ projectId: string; page?: number; size?: number; sort?: string }>(),
    'Load Many Success': props<{ page: PageResponse<TestSuite> }>(),
    'Load Many Failure': props<{ error: string }>(),

    'Create': props<{ projectId: string; request: TestSuiteCreateInput }>(),
    'Create Success': props<{ suite: TestSuite }>(),
    'Create Failure': props<{ error: string }>(),

    'Update': props<{ id: string; request: TestSuiteUpdateRequest }>(),
    'Update Success': props<{ suite: TestSuite }>(),
    'Update Failure': props<{ error: string }>(),

    'Remove': props<{ id: string }>(),
    'Remove Success': props<{ id: string }>(),
    'Remove Failure': props<{ error: string }>(),
  },
});
