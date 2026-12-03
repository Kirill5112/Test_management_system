import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, of, switchMap } from 'rxjs';
import { TestSuiteService } from '../../../core/api/test-suite.service';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { TestSuiteActions } from './test-suite.actions';

const toError = (e: unknown): string =>
  (e as { error?: ErrorResponse })?.error?.code ?? 'UNKNOWN';

export const loadTestSuites$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestSuiteService)) =>
    actions$.pipe(
      ofType(TestSuiteActions.loadMany),
      switchMap(({ projectId, page, size, sort }) =>
        svc.list({ projectId, page, size, sort }).pipe(
          map(page => TestSuiteActions.loadManySuccess({ page })),
          catchError(e => of(TestSuiteActions.loadManyFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const createTestSuite$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestSuiteService)) =>
    actions$.pipe(
      ofType(TestSuiteActions.create),
      concatMap(({ projectId, request }) =>
        svc.create(projectId, request).pipe(
          map(suite => TestSuiteActions.createSuccess({ suite })),
          catchError(e => of(TestSuiteActions.createFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateTestSuite$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestSuiteService)) =>
    actions$.pipe(
      ofType(TestSuiteActions.update),
      concatMap(({ id, request }) =>
        svc.update(id, request).pipe(
          map(suite => TestSuiteActions.updateSuccess({ suite })),
          catchError(e => of(TestSuiteActions.updateFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const removeTestSuite$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestSuiteService)) =>
    actions$.pipe(
      ofType(TestSuiteActions.remove),
      concatMap(({ id }) =>
        svc.delete(id).pipe(
          map(() => TestSuiteActions.removeSuccess({ id })),
          catchError(e => of(TestSuiteActions.removeFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const testSuiteEffects = {
  loadTestSuites$,
  createTestSuite$,
  updateTestSuite$,
  removeTestSuite$,
};
