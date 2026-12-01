import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { ErrorResponse } from '../models/error-response.model';

/** `GET /projects/{id}` грузит `projectContextGuard` — он сам вернёт UrlTree. */
const PROJECT_DETAIL_URL = /\/repository\/projects\/[0-9a-fA-F-]{36}$/;

/**
 * `GET /project-members/{projectId}/{userId}` вызывает `ProjectContextStore.loadMembership`.
 * 404 здесь ожидаем (owner без записи в participants — Б-5), snackbar не нужен.
 */
const MEMBERSHIP_DETAIL_URL = /\/repository\/project-members\/[0-9a-fA-F-]{36}\/[0-9a-fA-F-]{36}$/;

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackBar = inject(MatSnackBar);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      const body = err.error as Partial<ErrorResponse> | undefined;

      // 403/404 проекта обрабатываются guard'ом: не дублируем навигацию.
      if (
        req.method === 'GET' &&
        PROJECT_DETAIL_URL.test(req.url) &&
        (err.status === 403 || err.status === 404)
      ) {
        return throwError(() => err);
      }

      // 404 собственного членства штатен до Б-5 — молча пробрасываем guard'у.
      if (
        req.method === 'GET' &&
        MEMBERSHIP_DETAIL_URL.test(req.url) &&
        err.status === 404
      ) {
        return throwError(() => err);
      }

      // 403 — нет доступа к проекту или действию.
      if (err.status === 403) {
        if (!router.url.startsWith('/forbidden')) {
          void router.navigateByUrl('/forbidden');
        }
        return throwError(() => err);
      }

      const message = body?.message
        ?? (err.status === 0 ? 'Сервер недоступен' : `Ошибка ${err.status}`);

      snackBar.open(message, 'OK', { duration: 5000 });
      return throwError(() => err);
    })
  );
};
