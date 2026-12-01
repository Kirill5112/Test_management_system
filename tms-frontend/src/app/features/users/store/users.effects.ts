import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, of, switchMap } from 'rxjs';
import { UserService } from '../../../core/api/user.service';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { UsersActions } from './users.actions';

const toErrorCode = (err: unknown): string =>
  (err as { error?: ErrorResponse })?.error?.code ?? 'UNKNOWN';

export const loadUsers$ = createEffect(
  (actions$ = inject(Actions), svc = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.loadList),
      switchMap(({ page, size, sort }) =>
        svc.list({ page, size, sort: sort ?? 'createdAt,desc' }).pipe(
          map(page => UsersActions.loadListSuccess({ page })),
          catchError(err => of(UsersActions.loadListFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const createUser$ = createEffect(
  (actions$ = inject(Actions), svc = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.create),
      concatMap(({ body }) =>
        svc.create(body).pipe(
          map(user => UsersActions.createSuccess({ user })),
          catchError(err => of(UsersActions.createFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateUser$ = createEffect(
  (actions$ = inject(Actions), svc = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.update),
      concatMap(({ id, body }) =>
        svc.update(id, body).pipe(
          map(user => UsersActions.updateSuccess({ user })),
          catchError(err => of(UsersActions.updateFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const deactivateUser$ = createEffect(
  (actions$ = inject(Actions), svc = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.deactivate),
      concatMap(({ id }) =>
        svc.deactivate(id).pipe(
          map(() => UsersActions.deactivateSuccess({ id })),
          catchError(err => of(UsersActions.deactivateFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const changePassword$ = createEffect(
  (actions$ = inject(Actions), svc = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.changePassword),
      concatMap(({ id, body }) =>
        svc.changePassword(id, body).pipe(
          map(() => UsersActions.changePasswordSuccess({ id })),
          catchError(err => of(UsersActions.changePasswordFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const usersEffects = {
  loadUsers$, createUser$, updateUser$, deactivateUser$, changePassword$,
};
