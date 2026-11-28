import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ProjectService } from '../../../core/api/project.service';
import { ProjectContextStore } from './project-context.store';

/**
 * Загружает проект в `ProjectContextStore` до активации shell'а.
 *
 * Сегодня `GET /projects/{id}` успешен для любого id. После enforcement сервер
 * сам вернёт 403/404 не-участнику — тело guard'а не меняется.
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
    map((project) => {
      context.setProject(project);
      return true;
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
