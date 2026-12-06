import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, of, switchMap, tap } from 'rxjs';
import { BugReportService } from '../../../core/api/bug-report.service';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { NotificationService } from '../../../shared/notify/notification.service';
import { BugReportActions } from './bug-report.actions';

const toError = (e: unknown): string =>
  (e as { error?: ErrorResponse })?.error?.code ?? 'UNKNOWN';

export const loadBugReports$ = createEffect(
  (actions$ = inject(Actions), svc = inject(BugReportService)) =>
    actions$.pipe(
      ofType(BugReportActions.loadMany),
      switchMap(({ projectId, status, severity, assigneeId, reporterId, page, size, sort }) =>
        svc.list({ projectId, status, severity, assigneeId, reporterId, page, size, sort }).pipe(
          map(page => BugReportActions.loadManySuccess({ page })),
          catchError(e => of(BugReportActions.loadManyFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const loadBugReport$ = createEffect(
  (actions$ = inject(Actions), svc = inject(BugReportService)) =>
    actions$.pipe(
      ofType(BugReportActions.loadOne),
      switchMap(({ id }) =>
        svc.getById(id).pipe(
          map(bugReport => BugReportActions.loadOneSuccess({ bugReport })),
          catchError(e => of(BugReportActions.loadOneFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const createBugReport$ = createEffect(
  (actions$ = inject(Actions), svc = inject(BugReportService)) =>
    actions$.pipe(
      ofType(BugReportActions.create),
      concatMap(({ projectId, request }) =>
        svc.create(projectId, request).pipe(
          map(bugReport => BugReportActions.createSuccess({ bugReport })),
          catchError(e => of(BugReportActions.createFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateBugReport$ = createEffect(
  (actions$ = inject(Actions), svc = inject(BugReportService)) =>
    actions$.pipe(
      ofType(BugReportActions.update),
      concatMap(({ id, request }) =>
        svc.update(id, request).pipe(
          map(bugReport => BugReportActions.updateSuccess({ bugReport })),
          catchError(e => of(BugReportActions.updateFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

export const removeBugReport$ = createEffect(
  (actions$ = inject(Actions), svc = inject(BugReportService)) =>
    actions$.pipe(
      ofType(BugReportActions.remove),
      concatMap(({ id }) =>
        svc.delete(id).pipe(
          map(() => BugReportActions.removeSuccess({ id })),
          catchError(e => of(BugReportActions.removeFailure({ error: toError(e) }))),
        ),
      ),
    ),
  { functional: true },
);

/** Сообщения об успешных мутациях — ключ по типу action'а. */
const MESSAGES: Record<string, string> = {
  [BugReportActions.createSuccess.type]: 'Bug reported',
  [BugReportActions.updateSuccess.type]: 'Bug updated',
  [BugReportActions.removeSuccess.type]: 'Bug deleted',
};

export const notifyBugReport$ = createEffect(
  (actions$ = inject(Actions), notify = inject(NotificationService)) =>
    actions$.pipe(
      ofType(
        BugReportActions.createSuccess,
        BugReportActions.updateSuccess,
        BugReportActions.removeSuccess,
      ),
      tap((action) => {
        const message = MESSAGES[action.type];
        if (message) notify.success(message);
      }),
    ),
  { functional: true, dispatch: false },
);

export const bugReportEffects = {
  loadBugReports$,
  loadBugReport$,
  createBugReport$,
  updateBugReport$,
  removeBugReport$,
  notifyBugReport$,
};
