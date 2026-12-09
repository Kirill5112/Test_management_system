import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, from, map, of, switchMap } from 'rxjs';
import { ProjectService } from '../../../core/api/project.service';
import { ProjectContextStore } from './project-context.store';

/**
 * Загружает проект в `ProjectContextStore` до активации shell'а.
 *
 * Сервер (волна 5) сам проверяет членство: не-участнику `GET /projects/{id}`
 * вернёт 403/404 — guard переводит на `/forbidden` / `/not-found`.
 */
export const projectContextGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const api = inject(ProjectService);
  const context = inject(ProjectContextStore);

  const projectId = route.paramMap.get('projectId');
  if (!projectId) {
    return router.createUrlTree(['/not-found']);
  }

  if (context.project()?.id === projectId) {
    return true;
  }

    return api.getById(projectId).pipe(
      switchMap((project) => {
        context.setProject(project);
        // Membership грузится отдельно; ошибка (404 / сеть) не блокирует навигацию.
        return from(context.loadMembership(project.id)).pipe(
          map(() => true),
          catchError(() => of(true)),
        );
      }),
      catchError((err: HttpErrorResponse) =>
        of(router.createUrlTree([err.status === 403 ? '/forbidden' : '/not-found'])),
      ),
    );
};

/**
 * Write-доступ к настройкам проекта: только owner / MANAGER.
 * Проект к этому моменту уже загружен `projectContextGuard`.
 */
export const projectEditGuard: CanActivateFn = () => {
  const router = inject(Router);
  const context = inject(ProjectContextStore);
  return context.canEditProject() ? true : router.createUrlTree(['/forbidden']);
};

/**
 * Доступ к проектным экранам просмотра (участники, наборы, кейсы): любой
 * участник проекта. Write-операции дополнительно гейтятся `can*()` в шаблонах.
 */
export const projectViewGuard: CanActivateFn = () => {
  const router = inject(Router);
  const context = inject(ProjectContextStore);
  return context.canViewProject() ? true : router.createUrlTree(['/forbidden']);
};
