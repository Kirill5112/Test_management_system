import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, of, switchMap } from 'rxjs';
import { TestCaseService } from '../../../core/api/test-case.service';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { TestCaseActions } from './test-case.actions';

const toError = (e: unknown): string =>
  (e as { error?: ErrorResponse })?.error?.code ?? 'UNKNOWN';

export const loadTestCases$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestCaseService)) =>
    actions$.pipe(
      ofType(TestCaseActions.loadMany),
      switchMap(({ suiteId, projectId, page, size, sort }) =>
        svc.list({ suiteId, projectId, page, size, sort }).pipe(
          map(page => TestCaseActions.loadManySuccess({ page })),
          catchError(e => of(TestCaseActions.loadManyFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const loadTestCase$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestCaseService)) =>
    actions$.pipe(
      ofType(TestCaseActions.loadOne),
      switchMap(({ id }) =>
        svc.getById(id).pipe(
          map(testCase => TestCaseActions.loadOneSuccess({ testCase })),
          catchError(e => of(TestCaseActions.loadOneFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const createTestCase$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestCaseService)) =>
    actions$.pipe(
      ofType(TestCaseActions.create),
      concatMap(({ suiteId, request }) =>
        svc.create(suiteId, request).pipe(
          map(testCase => TestCaseActions.createSuccess({ testCase })),
          catchError(e => of(TestCaseActions.createFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateTestCase$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestCaseService)) =>
    actions$.pipe(
      ofType(TestCaseActions.update),
      concatMap(({ id, request }) =>
        svc.update(id, request).pipe(
          map(testCase => TestCaseActions.updateSuccess({ testCase })),
          catchError(e => of(TestCaseActions.updateFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const moveTestCase$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestCaseService)) =>
    actions$.pipe(
      ofType(TestCaseActions.move),
      concatMap(({ id, suiteId }) =>
        svc.move(id, suiteId).pipe(
          map(testCase => TestCaseActions.moveSuccess({ testCase })),
          catchError(e => of(TestCaseActions.moveFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const removeTestCase$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestCaseService)) =>
    actions$.pipe(
      ofType(TestCaseActions.remove),
      concatMap(({ id }) =>
        svc.delete(id).pipe(
          map(() => TestCaseActions.removeSuccess({ id })),
          catchError(e => of(TestCaseActions.removeFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const testCaseEffects = {
  loadTestCases$,
  loadTestCase$,
  createTestCase$,
  updateTestCase$,
  moveTestCase$,
  removeTestCase$,
};
