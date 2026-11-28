import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, of, switchMap } from 'rxjs';
import { TestResultService } from '../../../core/api/test-result.service';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { TestResultActions } from './test-result.actions';

const toError = (e: unknown): string => (e as { error?: ErrorResponse }).error?.code ?? 'UNKNOWN';

export const loadTestResults$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestResultService)) =>
    actions$.pipe(
      ofType(TestResultActions.loadMany),
      switchMap(({ testRunId, status, page, size, sort }) =>
        svc.list({ testRunId, status, page, size, sort }).pipe(
          map((page) => TestResultActions.loadManySuccess({ page })),
          catchError((e) => of(TestResultActions.loadManyFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const createTestResult$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestResultService)) =>
    actions$.pipe(
      ofType(TestResultActions.create),
      concatMap(({ testRunId, request }) =>
        svc.create(testRunId, request).pipe(
          map((result) => TestResultActions.createSuccess({ result })),
          catchError((e) => of(TestResultActions.createFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateTestResult$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestResultService)) =>
    actions$.pipe(
      ofType(TestResultActions.update),
      concatMap(({ id, request }) =>
        svc.update(id, request).pipe(
          map((result) => TestResultActions.updateSuccess({ result })),
          catchError((e) => of(TestResultActions.updateFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const deleteTestResult$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestResultService)) =>
    actions$.pipe(
      ofType(TestResultActions.delete),
      concatMap(({ id }) =>
        svc.delete(id).pipe(
          map(() => TestResultActions.deleteSuccess({ id })),
          catchError((e) => of(TestResultActions.deleteFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const testResultEffects = {
  loadTestResults$,
  createTestResult$,
  updateTestResult$,
  deleteTestResult$,
};
