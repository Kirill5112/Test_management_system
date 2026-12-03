import { createActionGroup, props } from '@ngrx/store';
import { PageResponse } from '../../../core/models/page-response.model';
import {
  TestCase, TestCaseCreateInput, TestCaseUpdateRequest,
} from '../../../core/models/test-case.model';

export const TestCaseActions = createActionGroup({
  source: 'TestCase',
  events: {
    'Load Many': props<{
      suiteId?: string;
      projectId?: string;
      page: number;
      size: number;
      sort?: string;
    }>(),
    'Load Many Success': props<{ page: PageResponse<TestCase> }>(),
    'Load Many Failure': props<{ error: string }>(),

    'Load One': props<{ id: string }>(),
    'Load One Success': props<{ testCase: TestCase }>(),
    'Load One Failure': props<{ error: string }>(),

    'Create': props<{ suiteId: string; request: TestCaseCreateInput }>(),
    'Create Success': props<{ testCase: TestCase }>(),
    'Create Failure': props<{ error: string }>(),

    'Update': props<{ id: string; request: TestCaseUpdateRequest }>(),
    'Update Success': props<{ testCase: TestCase }>(),
    'Update Failure': props<{ error: string }>(),

    'Move': props<{ id: string; suiteId: string }>(),
    'Move Success': props<{ testCase: TestCase }>(),
    'Move Failure': props<{ error: string }>(),

    'Remove': props<{ id: string }>(),
    'Remove Success': props<{ id: string }>(),
    'Remove Failure': props<{ error: string }>(),
  },
});
