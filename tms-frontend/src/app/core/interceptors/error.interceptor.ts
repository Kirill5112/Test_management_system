import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ErrorResponse } from '../models/error-response.model';
import { isAuthEndpoint } from './auth.interceptor';

/** `GET /projects/{id}` грузит `projectContextGuard` — он сам вернёт UrlTree. */
const PROJECT_DETAIL_URL = /\/repository\/projects\/[0-9a-fA-F-]{36}$/;

/**
 * `GET /project-members/{projectId}/{userId}` вызывает `ProjectContextStore.loadMembership`.
 * 404 здесь штатен (пользователь не участник) — snackbar не нужен.
 */
const MEMBERSHIP_DETAIL_URL = /\/repository\/project-members\/[0-9a-fA-F-]{36}\/[0-9a-fA-F-]{36}$/;

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackBar = inject(MatSnackBar);
  const router = inject(Router);
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      const body = err.error as Partial<ErrorResponse> | undefined;

      // 401 — нет токена / истёк / невалиден. Snackbar не показываем:
      // на login/register сообщение рисует форма, остальные случаи уводят на /login.
      if (err.status === 401) {
        if (!isAuthEndpoint(req.url)) {
          auth.logout();
          const returnUrl = router.url;
          void router.navigate(
            ['/login'],
            { queryParams: returnUrl.startsWith('/login') ? {} : { returnUrl } },
          );
        }
        return throwError(() => err);
      }

      // Ошибки формы login/register (401 уже выше, 409 — занятые username/email)
      // показывает сама форма.
      if (isAuthEndpoint(req.url) && err.status === 409) {
        return throwError(() => err);
      }

      // 403/404 проекта обрабатываются guard'ом: не дублируем навигацию.
      if (
        req.method === 'GET' &&
        PROJECT_DETAIL_URL.test(req.url) &&
        (err.status === 403 || err.status === 404)
      ) {
        return throwError(() => err);
      }

      // 404 собственного членства штатен (не участник) — молча пробрасываем guard'у.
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
