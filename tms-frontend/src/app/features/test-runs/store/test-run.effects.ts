import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, of, switchMap, tap } from 'rxjs';
import { TestRunService } from '../../../core/api/test-run.service';
import { NotificationService } from '../../../shared/notify/notification.service';
import { TestRunActions } from './test-run.actions';

const toError = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

export const loadTestRuns$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.loadMany),
      switchMap(({ projectId, status, page, size, sort }) =>
        svc.list({ projectId, status, page, size, sort }).pipe(
          map((page) => TestRunActions.loadManySuccess({ page })),
          catchError((e) => of(TestRunActions.loadManyFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const loadTestRun$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.loadOne),
      switchMap(({ id }) =>
        svc.getById(id).pipe(
          map((run) => TestRunActions.loadOneSuccess({ run })),
          catchError((e) => of(TestRunActions.loadOneFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

// Мутации — concatMap, чтобы быстрые клики не гонялись.
export const createTestRun$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.create),
      concatMap(({ projectId, request }) =>
        svc.create(projectId, request).pipe(
          map((run) => TestRunActions.createSuccess({ run })),
          catchError((e) => of(TestRunActions.createFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateTestRun$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.update),
      concatMap(({ id, request }) =>
        svc.update(id, request).pipe(
          map((run) => TestRunActions.updateSuccess({ run })),
          catchError((e) => of(TestRunActions.updateFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const startTestRun$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.start),
      concatMap(({ id }) =>
        svc.start(id).pipe(
          map((run) => TestRunActions.startSuccess({ run })),
          catchError((e) => of(TestRunActions.startFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const completeTestRun$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.complete),
      concatMap(({ id }) =>
        svc.complete(id).pipe(
          map((run) => TestRunActions.completeSuccess({ run })),
          catchError((e) => of(TestRunActions.completeFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const abortTestRun$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.abort),
      concatMap(({ id }) =>
        svc.abort(id).pipe(
          map((run) => TestRunActions.abortSuccess({ run })),
          catchError((e) => of(TestRunActions.abortFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const deleteTestRun$ = createEffect(
  (actions$ = inject(Actions), svc = inject(TestRunService)) =>
    actions$.pipe(
      ofType(TestRunActions.delete),
      concatMap(({ id }) =>
        svc.delete(id).pipe(
          map(() => TestRunActions.deleteSuccess({ id })),
          catchError((e) => of(TestRunActions.deleteFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

/** Сообщения об успешных мутациях — ключ по типу action'а. */
const MESSAGES: Record<string, string> = {
  [TestRunActions.createSuccess.type]: 'Test run created',
  [TestRunActions.updateSuccess.type]: 'Test run updated',
  [TestRunActions.deleteSuccess.type]: 'Test run deleted',
  [TestRunActions.startSuccess.type]: 'Test run started',
  [TestRunActions.completeSuccess.type]: 'Test run completed',
  [TestRunActions.abortSuccess.type]: 'Test run aborted',
};

export const notifyTestRun$ = createEffect(
  (actions$ = inject(Actions), notify = inject(NotificationService)) =>
    actions$.pipe(
      ofType(
        TestRunActions.createSuccess,
        TestRunActions.updateSuccess,
        TestRunActions.deleteSuccess,
        TestRunActions.startSuccess,
        TestRunActions.completeSuccess,
        TestRunActions.abortSuccess,
      ),
      tap((action) => {
        const message = MESSAGES[action.type];
        if (message) notify.success(message);
      }),
    ),
  { functional: true, dispatch: false },
);

export const testRunEffects = {
  loadTestRuns$,
  loadTestRun$,
  createTestRun$,
  updateTestRun$,
  startTestRun$,
  completeTestRun$,
  abortTestRun$,
  deleteTestRun$,
  notifyTestRun$,
};
