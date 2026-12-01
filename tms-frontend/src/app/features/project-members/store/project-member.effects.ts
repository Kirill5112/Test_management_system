import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, of, switchMap } from 'rxjs';
import { ProjectMemberService } from '../../../core/api/project-member.service';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { ProjectMemberActions } from './project-member.actions';

const toErrorCode = (err: unknown): string =>
  (err as { error?: ErrorResponse })?.error?.code ?? 'UNKNOWN';

export const loadProjectMembers$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectMemberService)) =>
    actions$.pipe(
      ofType(ProjectMemberActions.loadMany),
      switchMap(({ projectId, page, size, sort }) =>
        svc.list({ projectId, page, size, sort }).pipe(
          map(page => ProjectMemberActions.loadManySuccess({ page })),
          catchError(err => of(ProjectMemberActions.loadManyFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const createProjectMember$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectMemberService)) =>
    actions$.pipe(
      ofType(ProjectMemberActions.create),
      concatMap(({ projectId, request }) =>
        svc.create(projectId, request).pipe(
          map(member => ProjectMemberActions.createSuccess({ member })),
          catchError(err => of(ProjectMemberActions.createFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateProjectMemberRole$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectMemberService)) =>
    actions$.pipe(
      ofType(ProjectMemberActions.updateRole),
      concatMap(({ projectId, userId, request }) =>
        svc.updateRole(projectId, userId, request).pipe(
          map(member => ProjectMemberActions.updateRoleSuccess({ member })),
          catchError(err => of(ProjectMemberActions.updateRoleFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const removeProjectMember$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectMemberService)) =>
    actions$.pipe(
      ofType(ProjectMemberActions.remove),
      concatMap(({ projectId, userId }) =>
        svc.remove(projectId, userId).pipe(
          map(() => ProjectMemberActions.removeSuccess({ projectId, userId })),
          catchError(err => of(ProjectMemberActions.removeFailure({ error: toErrorCode(err) }))),
        ),
      ),
    ),
  { functional: true },
);

export const projectMemberEffects = {
  loadProjectMembers$, createProjectMember$, updateProjectMemberRole$, removeProjectMember$,
};
