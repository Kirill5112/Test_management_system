# Конспект 5 (новый): Angular Frontend — решения, стартовая реализация, что дальше

> Сводка по фронтенду TMS: зафиксированные решения, структура `tms-frontend/`, готовый код базовой инфраструктуры и фичи `Projects` (референс для копирования), а также что именно писать дальше — `TestRuns` и `TestResults`. Все API-вызовы идут **через Gateway** (`/api/repository/**`, `/api/execution/**`), CORS не настраивается — работает dev-server proxy.

---

## 1. Резюме решений

| # | Вопрос | Решение | Причина |
|---|---|---|---|
| 1 | Версия Angular | **22.x**, Node **24 LTS** | Angular 22 требует Node ≥ 22. Ставить через `nvm-windows` / `fnm`, не установщиком поверх. |
| 2 | Standalone vs NgModules | **Standalone** (default в 22) | Проще ленивая загрузка, всё по-современному. |
| 3 | State management | **Классический NgRx Store** (`@ngrx/store` + effects + entity + store-devtools), **не** Signal Store | Для roadmap-проекта Redux-паттерн даёт больше видимости (actions/reducers/effects/devtools). Signal Store — новее, но API ещё устаканивается; переход возможен позже. |
| 4 | Тесты фронта | **Jasmine/Karma** (default CLI) | Из коробки, без пляски с конфигом. Jest — если понадобится, потом. |
| 5 | Дизайн | **Material default** (`indigo-pink`) | По roadmap достаточно. Кастомная тема — отдельной задачей. |
| 6 | Структура репо | **Отдельная папка `tms-frontend/`** рядом с Maven-модулями, **не** Maven-модуль | `package.json` независим, Maven его не собирает. |
| 7 | CORS | **Angular dev-server proxy** (`proxy.conf.json`) → `localhost:8080`, **не** CORS на Gateway | Фронт вызывает относительные `/api/...`; dev-server проксирует на Gateway. Gateway видит запрос как обычный. |
| 8 | Zone vs Zoneless | **Zone-based** (`provideZoneChangeDetection({ eventCoalescing: true })`) | Default в 22, минимум сюрпризов. Zoneless — отдельной задачей. |

---

## 2. Стек и версии

| Слой | Компонент | Версия |
|---|---|---|
| Runtime | Node.js | 24 LTS |
| Framework | Angular | 22.x |
| CLI | `@angular/cli` | 22.x |
| UI | `@angular/material` | 22.x (theme `indigo-pink`, typography on, animations enabled) |
| State | `@ngrx/store`, `@ngrx/effects`, `@ngrx/store-devtools`, `@ngrx/entity` | 22.x |
| HTTP | `@angular/common/http` | из Angular |
| Тесты | Jasmine / Karma | из CLI |
| Package manager | npm | 10.x / 11.x |

---

## 3. Scaffolding (точные команды)

```bash
# pre-flight
node -v          # v24.x
npm -v           # 10.x / 11.x
npx -y @angular/cli@22 version
curl -s http://localhost:8080/api/repository/actuator/health   # UP
curl -s http://localhost:8080/api/execution/actuator/health    # UP

# генерация
cd tms/                               # корень репо
npx -y @angular/cli@22 new tms-frontend \
  --routing \
  --style=scss \
  --ssr=false \
  --standalone \
  --skip-git \
  --package-manager=npm

cd tms-frontend

# Material + NgRx
ng add @angular/material@22 --theme=indigo-pink --typography=true --animations=enabled
npm install @ngrx/store@22 @ngrx/effects@22 @ngrx/store-devtools@22 @ngrx/entity@22
```

**Не делать:** `ng add @angular/pwa`, `ng add @angular/ssr`, `ng add @angular/fire` — не нужны.

Без живого Gateway (`TMS-All` Compound в IDEA + `docker compose up -d`) фронт **не заработает**.

---

## 4. Структура проекта

```
tms-frontend/
├── proxy.conf.json                     ✅ готово
├── src/
│   ├── environments/
│   │   └── environment.ts              ✅ готово
│   ├── app/
│   │   ├── app.config.ts               ✅ готово
│   │   ├── app.routes.ts               ✅ готово
│   │   ├── app.component.ts
│   │   ├── core/
│   │   │   ├── api/                    ← HTTP-сервисы (по одному на ресурс)
│   │   │   │   ├── project.service.ts             ✅ готово
│   │   │   │   ├── test-run.service.ts            ⬜ TODO
│   │   │   │   └── test-result.service.ts         ⬜ TODO
│   │   │   ├── models/                 ← TS-типы, повторяют Java DTO
│   │   │   │   ├── error-response.model.ts        ✅ готово
│   │   │   │   ├── page-response.model.ts         ✅ готово
│   │   │   │   ├── project.model.ts               ✅ готово
│   │   │   │   ├── test-run.model.ts              ⬜ TODO
│   │   │   │   └── test-result.model.ts           ⬜ TODO
│   │   │   ├── interceptors/
│   │   │   │   └── error.interceptor.ts           ✅ готово
│   │   │   └── store/
│   │   │       └── app.state.ts        ← пусто (root store)
│   │   ├── layout/
│   │   │   └── main-layout/main-layout.component.ts   ✅ готово
│   │   └── features/
│   │       ├── projects/               ✅ готово целиком
│   │       │   ├── projects.routes.ts
│   │       │   ├── project-list/project-list.component.ts
│   │       │   ├── project-form/project-form.component.ts
│   │       │   └── store/
│   │       │       ├── projects.actions.ts
│   │       │       ├── projects.reducer.ts
│   │       │       ├── projects.effects.ts
│   │       │       └── projects.selectors.ts
│   │       ├── test-runs/              ⬜ TODO — по образцу Projects
│   │       └── test-results/           ⬜ TODO — по образцу Projects
│   └── styles.scss
└── package.json
```

---

## 5. Базовая инфраструктура (готово)

### 5.1. `proxy.conf.json`

```json
{
  "/api": {
    "target": "http://localhost:8080",
    "secure": false,
    "changeOrigin": true,
    "logLevel": "debug"
  }
}
```

В `angular.json` → `projects.tms-frontend.architect.serve.options.proxyConfig: "proxy.conf.json"`.

С этого момента `http://localhost:4200/api/repository/projects` → `http://localhost:8080/api/repository/projects` (Gateway, StripPrefix=2 → Repo). **CORS на бэкенде не нужен.**

### 5.2. `src/environments/environment.ts`

```typescript
export const environment = {
  production: false,
  apiUrl: '/api',
} as const;
```

### 5.3. Модели

**`core/models/error-response.model.ts`** — единый формат ошибок бэкенда (совпадает с `tms-common` `ErrorResponse`):

```typescript
export interface ErrorResponse {
  code: string;        // ErrorCode из tms-common (SCREAMING_SNAKE_CASE)
  message: string;
  timestamp?: string;  // ISO-8601 с offset
  path?: string;
}
```

**`core/models/page-response.model.ts`** — точная копия `PageResponse<T>` из `tms-common`:

```typescript
export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
}
```

**`core/models/project.model.ts`** — готово:

```typescript
export type ProjectStatus = 'ACTIVE' | 'ARCHIVED';

export interface Project {
  id: string;                      // UUID как строка
  key: string;
  name: string;
  description: string | null;
  ownerId: string;
  status: ProjectStatus;
  createdAt: string;               // ISO-8601 с offset
  updatedAt: string;
}

export interface ProjectCreateRequest {
  key: string;
  name: string;
  description?: string | null;
  ownerId: string;
  status?: ProjectStatus;          // опционально, бэк ставит ACTIVE по умолчанию
}

export interface ProjectUpdateRequest {
  key: string;
  name: string;
  description?: string | null;
  status: ProjectStatus;
  // ownerId в update НЕ передаём (иммутабельное поле)
}
```

**`test-run.model.ts` / `test-result.model.ts`** — ⬜ TODO, см. §8.1.

### 5.4. `core/interceptors/error.interceptor.ts`

```typescript
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { ErrorResponse } from '../models/error-response.model';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackBar = inject(MatSnackBar);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      const body = err.error as Partial<ErrorResponse> | undefined;
      const message = body?.message
        ?? (err.status === 0 ? 'Сервер недоступен' : `Ошибка ${err.status}`);

      snackBar.open(message, 'OK', { duration: 5000 });
      return throwError(() => err);
    })
  );
};
```

`code` (`ErrorCode`, например `PROJECT_NOT_FOUND`) остаётся доступен компонентам через `err.error.code` — если понадобится специфичная реакция.

### 5.5. `app.config.ts`

```typescript
import { ApplicationConfig, provideZoneChangeDetection, isDevMode } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideStore } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { provideStoreDevtools } from '@ngrx/store-devtools';

import { routes } from './app.routes';
import { errorInterceptor } from './core/interceptors/error.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([errorInterceptor])),
    provideAnimationsAsync(),
    provideStore({}),           // feature-сторы добавятся через provideState
    provideEffects([]),
    provideStoreDevtools({ maxAge: 25, logOnly: !isDevMode() }),
  ],
};
```

### 5.6. `app.routes.ts` — ленивая загрузка фич

```typescript
import { Routes } from '@angular/router';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

export const routes: Routes = [
  {
    path: '',
    component: MainLayoutComponent,
    children: [
      { path: '', redirectTo: 'projects', pathMatch: 'full' },
      {
        path: 'projects',
        loadChildren: () =>
          import('./features/projects/projects.routes').then(m => m.PROJECTS_ROUTES),
      },
      {
        path: 'test-runs',
        loadChildren: () =>
          import('./features/test-runs/test-runs.routes').then(m => m.TEST_RUNS_ROUTES),
      },
      {
        path: 'test-results',
        loadChildren: () =>
          import('./features/test-results/test-results.routes').then(m => m.TEST_RESULTS_ROUTES),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
```

> ⚠️ Для `test-runs` и `test-results` файлы `*.routes.ts` ещё не созданы — импорт сейчас ссылается на TODO-модули.

### 5.7. `layout/main-layout/main-layout.component.ts`

```typescript
import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet, RouterLink, RouterLinkActive,
    MatSidenavModule, MatToolbarModule, MatListModule, MatIconModule,
  ],
  template: `
    <mat-sidenav-container class="app-container">
      <mat-sidenav mode="side" opened class="app-sidenav">
        <mat-toolbar>TMS</mat-toolbar>
        <mat-nav-list>
          <a mat-list-item routerLink="/projects" routerLinkActive="active">
            <mat-icon matListItemIcon>folder</mat-icon>
            <span matListItemTitle>Projects</span>
          </a>
          <a mat-list-item routerLink="/test-runs" routerLinkActive="active">
            <mat-icon matListItemIcon>play_circle</mat-icon>
            <span matListItemTitle>Test Runs</span>
          </a>
          <a mat-list-item routerLink="/test-results" routerLinkActive="active">
            <mat-icon matListItemIcon>check_circle</mat-icon>
            <span matListItemTitle>Test Results</span>
          </a>
        </mat-nav-list>
      </mat-sidenav>

      <mat-sidenav-content class="app-content">
        <mat-toolbar color="primary">TMS</mat-toolbar>
        <div class="page">
          <router-outlet />
        </div>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: [`
    .app-container { height: 100vh; }
    .app-sidenav { width: 240px; }
    .app-content { display: flex; flex-direction: column; }
    .page { padding: 24px; flex: 1; overflow: auto; }
    .active { background: rgba(63, 81, 181, 0.12); }
  `],
})
export class MainLayoutComponent {}
```

---

## 6. Feature `Projects` — референсная реализация (готово)

Все остальные фичи (`TestRuns`, `TestResults`) копируют этот паттерн с точностью до имён.

### 6.1. `core/api/project.service.ts`

```typescript
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../models/page-response.model';
import { Project, ProjectCreateRequest, ProjectStatus, ProjectUpdateRequest } from '../models/project.model';

export interface ProjectListQuery {
  page?: number;
  size?: number;
  sort?: string;
  status?: ProjectStatus;
  ownerId?: string;
}

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/repository/projects`;

  list(query: ProjectListQuery = {}): Observable<PageResponse<Project>> {
    let params = new HttpParams();
    if (query.page !== undefined)   params = params.set('page', query.page);
    if (query.size !== undefined)   params = params.set('size', query.size);
    if (query.sort)                 params = params.set('sort', query.sort);
    if (query.status)               params = params.set('status', query.status);
    if (query.ownerId)              params = params.set('ownerId', query.ownerId);

    return this.http.get<PageResponse<Project>>(this.baseUrl, { params });
  }

  getById(id: string): Observable<Project> {
    return this.http.get<Project>(`${this.baseUrl}/${id}`);
  }

  getByKey(key: string): Observable<Project> {
    return this.http.get<Project>(`${this.baseUrl}/by-key/${key}`);
  }

  create(body: ProjectCreateRequest): Observable<Project> {
    return this.http.post<Project>(this.baseUrl, body);
  }

  update(id: string, body: ProjectUpdateRequest): Observable<Project> {
    return this.http.put<Project>(`${this.baseUrl}/${id}`, body);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
```

### 6.2. `store/projects.actions.ts`

```typescript
import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { PageResponse } from '../../../core/models/page-response.model';
import { Project, ProjectCreateRequest, ProjectUpdateRequest } from '../../../core/models/project.model';

export const ProjectsActions = createActionGroup({
  source: 'Projects',
  events: {
    'Load List':         props<{ page: number; size: number }>(),
    'Load List Success': props<{ page: PageResponse<Project> }>(),
    'Load List Failure': props<{ error: string }>(),

    'Create':         props<{ body: ProjectCreateRequest }>(),
    'Create Success': props<{ project: Project }>(),
    'Create Failure': props<{ error: string }>(),

    'Update':         props<{ id: string; body: ProjectUpdateRequest }>(),
    'Update Success': props<{ project: Project }>(),
    'Update Failure': props<{ error: string }>(),

    'Delete':         props<{ id: string }>(),
    'Delete Success': props<{ id: string }>(),
    'Delete Failure': props<{ error: string }>(),
  },
});
```

### 6.3. `store/projects.reducer.ts`

```typescript
import { createReducer, on } from '@ngrx/store';
import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { Project } from '../../../core/models/project.model';
import { ProjectsActions } from './projects.actions';

export interface ProjectsState extends EntityState<Project> {
  totalElements: number;
  page: number;
  size: number;
  loading: boolean;
  error: string | null;
}

export const projectsAdapter = createEntityAdapter<Project>();

const initialState: ProjectsState = projectsAdapter.getInitialState({
  totalElements: 0,
  page: 0,
  size: 20,
  loading: false,
  error: null,
});

export const projectsReducer = createReducer(
  initialState,
  on(ProjectsActions.loadList, (s, { page, size }) => ({ ...s, loading: true, error: null, page, size })),
  on(ProjectsActions.loadListSuccess, (s, { page }) =>
    projectsAdapter.setAll(page.content, {
      ...s,
      totalElements: page.totalElements,
      page: page.number,
      size: page.size,
      loading: false,
    })),
  on(ProjectsActions.loadListFailure, (s, { error }) => ({ ...s, loading: false, error })),

  on(ProjectsActions.createSuccess, (s, { project }) =>
    projectsAdapter.upsertOne(project, s)),
  on(ProjectsActions.updateSuccess, (s, { project }) =>
    projectsAdapter.updateOne({ id: project.id, changes: project }, s)),
  on(ProjectsActions.deleteSuccess, (s, { id }) =>
    projectsAdapter.removeOne(id, s)),
);
```

### 6.4. `store/projects.effects.ts`

```typescript
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, of, switchMap } from 'rxjs';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { ProjectService } from '../../../core/api/project.service';
import { ProjectsActions } from './projects.actions';

export const loadProjects$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectService)) =>
    actions$.pipe(
      ofType(ProjectsActions.loadList),
      switchMap(({ page, size }) =>
        svc.list({ page, size, sort: 'createdAt,desc' }).pipe(
          map(pageResponse => ProjectsActions.loadListSuccess({ page: pageResponse })),
          catchError(err => of(ProjectsActions.loadListFailure({ error: (err.error as ErrorResponse)?.code ?? 'UNKNOWN' }))),
        ),
      ),
    ),
  { functional: true },
);

export const createProject$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectService)) =>
    actions$.pipe(
      ofType(ProjectsActions.create),
      switchMap(({ body }) =>
        svc.create(body).pipe(
          map(project => ProjectsActions.createSuccess({ project })),
          catchError(err => of(ProjectsActions.createFailure({ error: (err.error as ErrorResponse)?.code ?? 'UNKNOWN' }))),
        ),
      ),
    ),
  { functional: true },
);

export const updateProject$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectService)) =>
    actions$.pipe(
      ofType(ProjectsActions.update),
      switchMap(({ id, body }) =>
        svc.update(id, body).pipe(
          map(project => ProjectsActions.updateSuccess({ project })),
          catchError(err => of(ProjectsActions.updateFailure({ error: (err.error as ErrorResponse)?.code ?? 'UNKNOWN' }))),
        ),
      ),
    ),
  { functional: true },
);

export const deleteProject$ = createEffect(
  (actions$ = inject(Actions), svc = inject(ProjectService)) =>
    actions$.pipe(
      ofType(ProjectsActions.delete),
      switchMap(({ id }) =>
        svc.delete(id).pipe(
          map(() => ProjectsActions.deleteSuccess({ id })),
          catchError(err => of(ProjectsActions.deleteFailure({ error: (err.error as ErrorResponse)?.code ?? 'UNKNOWN' }))),
        ),
      ),
    ),
  { functional: true },
);

export const projectsEffects = [loadProjects$, createProject$, updateProject$, deleteProject$];
```

### 6.5. `store/projects.selectors.ts`

```typescript
import { createFeatureSelector, createSelector } from '@ngrx/store';
import { projectsAdapter, ProjectsState } from './projects.reducer';

export const selectProjectsState = createFeatureSelector<ProjectsState>('projects');
export const { selectAll: selectAllProjects, selectTotal: selectProjectsTotal } =
  projectsAdapter.getSelectors(selectProjectsState);
export const selectProjectsLoading = createSelector(selectProjectsState, s => s.loading);
export const selectProjectsError = createSelector(selectProjectsState, s => s.error);
```

### 6.6. `projects.routes.ts`

```typescript
import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { projectsReducer } from './store/projects.reducer';
import { projectsEffects } from './store/projects.effects';

export const PROJECTS_ROUTES: Routes = [
  {
    path: '',
    providers: [
      provideState({ name: 'projects', reducer: projectsReducer }),
      provideEffects(projectsEffects),
    ],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./project-list/project-list.component').then(m => m.ProjectListComponent),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./project-form/project-form.component').then(m => m.ProjectFormComponent),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./project-form/project-form.component').then(m => m.ProjectFormComponent),
      },
    ],
  },
];
```

### 6.7. `project-list/project-list.component.ts`

```typescript
import { Component, OnInit, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { ProjectsActions } from '../store/projects.actions';   // ← см. §6.9
import { selectAllProjects, selectProjectsLoading, selectProjectsTotal } from '../store/projects.selectors';

@Component({
  selector: 'app-project-list',
  standalone: true,
  imports: [
    AsyncPipe, RouterLink,
    MatTableModule, MatPaginatorModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, MatChipsModule,
  ],
  template: `
    <div class="header">
      <h1>Projects</h1>
      <button mat-flat-button color="primary" routerLink="new">
        <mat-icon>add</mat-icon> New project
      </button>
    </div>

    @if (loading$ | async) {
      <mat-progress-spinner mode="indeterminate" diameter="40" />
    }

    <table mat-table [dataSource]="projects$ | async" class="mat-elevation-z2">
      <ng-container matColumnDef="key">
        <th mat-header-cell *matHeaderCellDef>Key</th>
        <td mat-cell *matCellDef="let p"><code>{{ p.key }}</code></td>
      </ng-container>
      <ng-container matColumnDef="name">
        <th mat-header-cell *matHeaderCellDef>Name</th>
        <td mat-cell *matCellDef="let p">{{ p.name }}</td>
      </ng-container>
      <ng-container matColumnDef="status">
        <th mat-header-cell *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let p">
          <mat-chip [highlighted]="p.status === 'ACTIVE'">{{ p.status }}</mat-chip>
        </td>
      </ng-container>
      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let p">
          <a mat-icon-button [routerLink]="[p.id, 'edit']"><mat-icon>edit</mat-icon></a>
          <button mat-icon-button (click)="remove(p.id)"><mat-icon>delete</mat-icon></button>
        </td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols"></tr>
    </table>

    <mat-paginator
      [length]="(total$ | async) ?? 0"
      [pageSize]="20"
      [pageSizeOptions]="[10, 20, 50]"
      (page)="onPage($event)" />
  `,
  styles: [`
    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    table { width: 100%; }
  `],
})
export class ProjectListComponent implements OnInit {
  private readonly store = inject(Store);

  readonly projects$ = this.store.select(selectAllProjects);
  readonly loading$ = this.store.select(selectProjectsLoading);
  readonly total$ = this.store.select(selectProjectsTotal);
  readonly cols = ['key', 'name', 'status', 'actions'];

  ngOnInit(): void {
    this.store.dispatch(ProjectsActions.loadList({ page: 0, size: 20 }));
  }

  onPage(e: PageEvent): void {
    this.store.dispatch(ProjectsActions.loadList({ page: e.pageIndex, size: e.pageSize }));
  }

  remove(id: string): void {
    if (confirm('Delete project?')) {
      this.store.dispatch(ProjectsActions.delete({ id }));
    }
  }
}
```

### 6.8. `project-form/project-form.component.ts`

```typescript
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { take } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { ProjectService } from '../../../core/api/project.service';
import { ProjectsActions } from '../store/projects.actions';   // ← см. §6.9

@Component({
  selector: 'app-project-form',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatFormFieldModule, MatInputModule,
    MatButtonModule, MatSelectModule,
  ],
  template: `
    <h1>{{ isEdit ? 'Edit project' : 'New project' }}</h1>

    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <mat-form-field>
        <mat-label>Key</mat-label>
        <input matInput formControlName="key" maxlength="20" />
        @if (form.controls.key.hasError('pattern')) {
          <mat-error>Должно быть ^[A-Z][A-Z0-9_]&#123;1,19&#125;$</mat-error>
        }
      </mat-form-field>

      <mat-form-field>
        <mat-label>Name</mat-label>
        <input matInput formControlName="name" maxlength="255" />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Description</mat-label>
        <textarea matInput formControlName="description" rows="3"></textarea>
      </mat-form-field>

      <mat-form-field>
        <mat-label>Owner ID (UUID)</mat-label>
        <input matInput formControlName="ownerId" />
      </mat-form-field>

      @if (isEdit) {
        <mat-form-field>
          <mat-label>Status</mat-label>
          <mat-select formControlName="status">
            <mat-option value="ACTIVE">ACTIVE</mat-option>
            <mat-option value="ARCHIVED">ARCHIVED</mat-option>
          </mat-select>
        </mat-form-field>
      }

      <div class="actions">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="form.invalid">Save</button>
      </div>
    </form>
  `,
  styles: [`
    .form { display: flex; flex-direction: column; max-width: 560px; gap: 12px; }
    .actions { display: flex; gap: 8px; }
  `],
})
export class ProjectFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly api = inject(ProjectService);

  readonly form = this.fb.nonNullable.group({
    key:         ['', [Validators.required, Validators.pattern(/^[A-Z][A-Z0-9_]{1,19}$/)]],
    name:        ['', [Validators.required]],
    description: [null as string | null],
    ownerId:     ['', [Validators.required]],
    status:      ['ACTIVE' as 'ACTIVE' | 'ARCHIVED'],
  });

  get isEdit(): boolean {
    return this.route.snapshot.paramMap.has('id');
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.form.controls.key.disable();
      this.api.getById(id).pipe(take(1)).subscribe(p => {
        this.form.patchValue({
          key: p.key,
          name: p.name,
          description: p.description,
          ownerId: p.ownerId,
          status: p.status,
        });
      });
    }
  }

  submit(): void {
    if (this.form.invalid) return;
    const raw = this.form.getRawValue();
    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.store.dispatch(ProjectsActions.update({
        id,
        body: { key: raw.key!, name: raw.name, description: raw.description, status: raw.status },
      }));
    } else {
      this.store.dispatch(ProjectsActions.create({
        body: { key: raw.key, name: raw.name, description: raw.description, ownerId: raw.ownerId },
      }));
    }
    this.router.navigate(['/projects']);
  }

  cancel(): void {
    this.router.navigate(['/projects']);
  }
}
```

**Про `ownerId`:** на форме — простой UUID-инпут. На следующем шаге (опционально) — `mat-select` со списком пользователей через `UserService`. Для E2E smoke хватит UUID из ранее созданного юзера.

### 6.9. ⚠️ Известные правки к плану (import paths)

В исходном плане в компонентах указан неверный относительный путь к стору: `./store/...` вместо `../store/...`. Файлы `project-list.component.ts` и `project-form.component.ts` лежат в подпапках `features/projects/project-list/` и `features/projects/project-form/`, а стор — в `features/projects/store/`. При копировании плана в код **обязательно поправить**:

- `project-list.component.ts`:
   - `'./store/projects.actions'` → `'../store/projects.actions'`
   - `'./store/projects.selectors'` → `'../store/projects.selectors'`
   - (был ещё `'./store/projects.reducer'` — не используется напрямую в компоненте, но если понадобится — тоже `'../store/'`)
- `project-form.component.ts`:
   - `'./store/projects.actions'` → `'../store/projects.actions'`

`projects.routes.ts` лежит в `features/projects/` — ему `'./store/...'` **корректно**.

---

## 7. Соответствие frontend → Gateway → backend

Фронт всегда ходит на `http://localhost:4200/api/...` (relative). Proxy → `localhost:8080` (Gateway). Gateway делает `StripPrefix=2` и маршрутизирует по Eureka.

| Frontend Service | HTTP | Frontend URL (relative) | Gateway → backend |
|---|---|---|---|
| `ProjectService` | GET | `/api/repository/projects?page=&size=&sort=&status=&ownerId=` | Repo `GET /projects` |
| `ProjectService` | GET | `/api/repository/projects/{id}` | Repo `GET /projects/{id}` |
| `ProjectService` | GET | `/api/repository/projects/by-key/{key}` | Repo `GET /projects/by-key/{key}` |
| `ProjectService` | POST | `/api/repository/projects` | Repo `POST /projects` |
| `ProjectService` | PUT | `/api/repository/projects/{id}` | Repo `PUT /projects/{id}` |
| `ProjectService` | DELETE | `/api/repository/projects/{id}` | Repo `DELETE /projects/{id}` |
| `TestRunService` | GET | `/api/execution/test-runs?projectId=&status=&page=&size=&sort=` | Exec `GET /test-runs` |
| `TestRunService` | GET | `/api/execution/test-runs/{id}` | Exec `GET /test-runs/{id}` |
| `TestRunService` | POST | `/api/execution/test-runs` | Exec `POST /test-runs` |
| `TestRunService` | PUT | `/api/execution/test-runs/{id}` | Exec `PUT /test-runs/{id}` |
| `TestRunService` | PATCH | `/api/execution/test-runs/{id}/start` | Exec `PATCH /test-runs/{id}/start` |
| `TestRunService` | PATCH | `/api/execution/test-runs/{id}/complete` | Exec `PATCH /test-runs/{id}/complete` |
| `TestRunService` | PATCH | `/api/execution/test-runs/{id}/abort` | Exec `PATCH /test-runs/{id}/abort` |
| `TestRunService` | DELETE | `/api/execution/test-runs/{id}` | Exec `DELETE /test-runs/{id}` |
| `TestResultService` | GET | `/api/execution/test-results?testRunId=&status=&page=&size=&sort=` | Exec `GET /test-results` |
| `TestResultService` | GET | `/api/execution/test-results/{id}` | Exec `GET /test-results/{id}` |
| `TestResultService` | POST | `/api/execution/test-results` | Exec `POST /test-results` |
| `TestResultService` | PUT | `/api/execution/test-results/{id}` | Exec `PUT /test-results/{id}` |
| `TestResultService` | DELETE | `/api/execution/test-results/{id}` | Exec `DELETE /test-results/{id}` |

---

## 8. Что дальше — `TestRuns` и `TestResults`

Копия структуры `Projects` (сервис + actions + reducer + effects + selectors + routes + list + form), отличия — в сервисе, эндпоинтах и кнопках переходов.

### 8.1. Модели (⬜ TODO)

**`core/models/test-run.model.ts`** — поля из Конспекта 1 §4.2:

```typescript
export type TestRunStatus = 'CREATED' | 'IN_PROGRESS' | 'COMPLETED' | 'ABORTED';

export interface TestRun {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  status: TestRunStatus;
  environment: string | null;
  buildVersion: string | null;
  startedAt: string | null;         // ISO-8601, null пока не started
  finishedAt: string | null;        // ISO-8601, null пока не completed
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestRunCreateRequest {
  projectId: string;                // Feign-валидация на бэке
  name: string;
  description?: string | null;
  environment?: string | null;
  buildVersion?: string | null;
  createdById: string;              // Feign-валидация на бэке
  // status ставит бэк (CREATED), не передаём
}

export interface TestRunUpdateRequest {
  name: string;
  description?: string | null;
  environment?: string | null;
  buildVersion?: string | null;
  // projectId / createdById — иммутабельны (ignore в маппере)
  // status меняется только через PATCH start/complete/abort
}
```

**`core/models/test-result.model.ts`** — поля из Конспекта 1 §4.2:

```typescript
export type TestResultStatus = 'PASSED' | 'FAILED' | 'BLOCKED' | 'SKIPPED';

export interface TestResult {
  id: string;
  testRunId: string;
  testCaseId: string;
  status: TestResultStatus;
  comment: string | null;
  actualResult: string | null;
  durationMs: number | null;
  executedById: string | null;
  executedAt: string | null;        // ISO-8601, ставит бэк
  createdAt: string;
  updatedAt: string;
}

export interface TestResultCreateRequest {
  testRunId: string;                // прогон должен быть IN_PROGRESS (guard на бэке)
  testCaseId: string;               // Feign-валидация
  status: TestResultStatus;
  comment?: string | null;
  actualResult?: string | null;
  durationMs?: number | null;
  executedById?: string | null;     // Feign-валидация, если задан
  // executedAt ставит бэк, не передаём
}

export interface TestResultUpdateRequest {
  status: TestResultStatus;
  comment?: string | null;
  actualResult?: string | null;
  durationMs?: number | null;
  // testRunId / testCaseId — иммутабельны
}
```

### 8.2. `TestRuns` — сервис + store + list + form

**`core/api/test-run.service.ts`** — база: `${environment.apiUrl}/execution/test-runs`.

```typescript
export interface TestRunListQuery {
  projectId?: string;
  status?: TestRunStatus;
  page?: number;
  size?: number;
  sort?: string;
}

@Injectable({ providedIn: 'root' })
export class TestRunService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/execution/test-runs`;

  list(query: TestRunListQuery = {}): Observable<PageResponse<TestRun>> { /* как в ProjectService */ }
  getById(id: string): Observable<TestRun> { /* ... */ }
  create(body: TestRunCreateRequest): Observable<TestRun> { /* POST */ }
  update(id: string, body: TestRunUpdateRequest): Observable<TestRun> { /* PUT */ }

  // Переходы статусов — PATCH, ответ — обновлённый TestRun
  start(id: string): Observable<TestRun> {
    return this.http.patch<TestRun>(`${this.baseUrl}/${id}/start`, {});
  }
  complete(id: string): Observable<TestRun> {
    return this.http.patch<TestRun>(`${this.baseUrl}/${id}/complete`, {});
  }
  abort(id: string): Observable<TestRun> {
    return this.http.patch<TestRun>(`${this.baseUrl}/${id}/abort`, {});
  }

  delete(id: string): Observable<void> { /* DELETE */ }
}
```

**Actions** — `createActionGroup` с `source: 'TestRuns'`, события:

```
'Load List'          props<{ projectId?: string; status?: TestRunStatus; page: number; size: number }>()
'Load List Success'  props<{ page: PageResponse<TestRun> }>()
'Load List Failure'  props<{ error: string }>()

'Create' / 'Create Success' / 'Create Failure'   (props: body / testRun / error)
'Update' / 'Update Success' / 'Update Failure'   (props: { id, body } / testRun / error)

'Start'          props<{ id: string }>()
'Start Success'  props<{ testRun: TestRun }>()
'Start Failure'  props<{ error: string }>()

'Complete' / 'Complete Success' / 'Complete Failure'
'Abort'    / 'Abort Success'    / 'Abort Failure'

'Delete' / 'Delete Success' / 'Delete Failure'
```

**Reducer** — тот же `EntityState<TestRun>` + поля `totalElements, page, size, loading, error`. Success-actions переходов:

```typescript
on(TestRunsActions.startSuccess,    (s, { testRun }) => testRunsAdapter.updateOne({ id: testRun.id, changes: testRun }, s)),
on(TestRunsActions.completeSuccess, (s, { testRun }) => testRunsAdapter.updateOne({ id: testRun.id, changes: testRun }, s)),
on(TestRunsActions.abortSuccess,    (s, { testRun }) => testRunsAdapter.updateOne({ id: testRun.id, changes: testRun }, s)),
```

**Effects** — по одному на `loadList`, `create`, `update`, `start`, `complete`, `abort`, `delete`. `start`/`complete`/`abort` — `switchMap` на соответствующий сервис-метод, `map` на success-action.

**List component** — таблица колонок `['name', 'projectId', 'status', 'environment', 'createdAt', 'actions']`, кнопки по статусу (матрица переходов из Конспекта 2 §14.1):

| Кнопка | Условие видимости | Действие |
|---|---|---|
| edit | `status === 'CREATED'` | routerLink `[id, 'edit']` |
| start | `status === 'CREATED'` | dispatch `start({ id })` |
| complete | `status === 'IN_PROGRESS'` | dispatch `complete({ id })` |
| abort | `status === 'CREATED' \|\| status === 'IN_PROGRESS'` | dispatch `abort({ id })` |
| delete | `status === 'CREATED'` | confirm + dispatch `delete({ id })` |

При `409 TEST_RUN_INVALID_STATE` snackbar покажет сообщение бэка (interceptor уже это делает). Кнопки **не дизейблить агрессивно** — пусть бэк скажет правду (это визуализирует матрицу переходов).

**Form component** — `create` + `edit` в одном, поля: `projectId` (UUID-инпут), `name`, `description`, `environment`, `buildVersion`, `createdById` (UUID-инпут, только при create). `status` **не редактируется** — только через кнопки переходов. При `edit` — `projectId`/`createdById` дизейблим и не отправляем (их нет в `TestRunUpdateRequest`).

### 8.3. `TestResults` — сервис + store + list + form

**`core/api/test-result.service.ts`** — база: `${environment.apiUrl}/execution/test-results`.

```typescript
export interface TestResultListQuery {
  testRunId?: string;               // обязателен на экране (list внутри прогона)
  status?: TestResultStatus;
  page?: number;
  size?: number;
  sort?: string;
}

// методы: list / getById / create / update / delete
```

**Actions** — `source: 'TestResults'`, аналогично Projects (без start/complete/abort).

**Reducer** — `EntityState<TestResult>` + поля пагинации.

**Effects** — `loadList` (с фильтром `testRunId`), `create`, `update`, `delete`.

**List component** — фильтр по `testRunId` берётся из query param (`?testRunId=...`) или из route param, если экран вложен в прогон. Колонки: `['testCaseId', 'status', 'durationMs', 'executedById', 'executedAt', 'actions']`.

**Кнопка «Add result»** видна **только когда прогон `IN_PROGRESS`**. Для этого компоненту нужен `testRun` — либо грузить через `TestRunService.getById(testRunId)`, либо получать из родительского компонента/route-resolver. **Решение:** на этом шаге — грузить в компоненте через `TestRunService` (`take(1)`) и хранить `testRunStatus` локально.

**Form component** — `create` + `edit`. Поля: `testCaseId` (UUID-инпут), `status` (select: PASSED/FAILED/BLOCKED/SKIPPED), `comment`, `actualResult`, `durationMs` (number), `executedById` (UUID-инпут, опционально). При `edit` — `testRunId`/`testCaseId` дизейблим и не отправляем.

**Обработка 409 `TEST_RESULT_ALREADY_EXISTS`** — при create на дубликат `(testRunId, testCaseId)`. Interceptor покажет snackbar с message от бэка. Специфичной реакции в компоненте не требуется.

### 8.4. Матрица переходов и guard (шпаргалка)

- `TestRun` (Конспект 2 §14.1):
   - `CREATED`: start ✅, update ✅, delete ✅, complete ❌, abort ✅
   - `IN_PROGRESS`: start ❌, complete ✅ (+`finishedAt` + Kafka publish), abort ✅, update ❌, delete ❌
   - `COMPLETED` / `ABORTED`: всё ❌ (409)
- `TestResult` (Конспект 2 §14.2): `create`/`update`/`delete` — **только когда прогон `IN_PROGRESS`** (иначе `409 TEST_RUN_INVALID_STATE`). `list`/`getById` — всегда.

---

## 9. Порядок имплементации

| # | Шаг | Проверка |
|---|---|---|
| 1 | Scaffolding (§3), proxy (§5.1), environment (§5.2), layout + routes (§5.6–5.7), interceptor (§5.4) | `npm start`, страница открывается, `/api/repository/projects` в Network → 200 |
| 2 | Models + `ProjectService` (§5.3, §6.1) | В Network list возвращает `PageResponse` с реальными проектами |
| 3 | NgRx projects store (§6.2–6.5) + list-компонент (§6.7) | Список проектов виден, пагинация работает |
| 4 | Форма create/edit (§6.8) | Создание через UI → запись в БД (`psql`) → snackbar не появляется → на list виден |
| 5 | **TestRuns**: service + store + list + кнопки start/complete/abort | Полный цикл CREATED → IN_PROGRESS → COMPLETED; при complete — в логах Repo `Received TestRunFinished` |
| 6 | **TestResults**: service + store + list + форма, с guard IN_PROGRESS | Создание при `IN_PROGRESS` → 201; при `COMPLETED` — 409 `TEST_RUN_INVALID_STATE` (snackbar) |
| 7 | (опц.) `Users` feature для выбора `ownerId` в форме проекта | `mat-select` вместо текстового UUID |

**Не переходить к следующему шагу, пока текущий не работает end-to-end.**

---

## 10. E2E проверка фронта (после шага 6)

```bash
# Терминал 1 — backend
docker compose up -d
# IDEA Compound TMS-All

# Терминал 2 — frontend
cd tms-frontend
npm start      # http://localhost:4200
```

В браузере:

1. **Projects → New** → создать проект (`ownerId` = UUID из ранее созданного юзера) → 201, редирект на list, проект виден.
2. **Test Runs → New** → создать прогон (`projectId` = UUID проекта, `createdById` = UUID юзера) → 201, список показывает `CREATED`.
3. Кнопка **start** → статус `IN_PROGRESS`, появилась кнопка **complete**.
4. **Test Results → New** (внутри прогона) → create result → 201.
5. **Test Runs → complete** → статус `COMPLETED`:
   - в логах Exec: `Published TestRunFinished summary=...`
   - в логах Repo: `Received TestRunFinished`
6. `psql`:
   ```sql
   SELECT * FROM test_repository.audit_log ORDER BY received_at DESC LIMIT 1;
   -- запись event_type='TestRunFinished', aggregate_id=RUN_ID
   ```

Если шаг 5–6 прошёл — **фронт связан с бэком, Kafka работает, audit_log пишется.**

---

## 11. Что явно НЕ делать на этом шаге

- JWT / Security (шаг 10 roadmap).
- Observability / Tracing (шаг 11).
- Кастомная тема Material / полноценный дизайн.
- Signal Store вместо классического NgRx — отложить.
- Testcontainers IT на фронте — не нужны.
- Раздувать `User`-экран (пока только UUID-инпут для `ownerId` / `createdById` / `executedById`).

---

## 12. Правила и подводные камни

1. **Все API-вызовы — relative `/api/...`**, никогда `http://localhost:8080` напрямую. Иначе CORS.
2. **Proxy работает только в dev (`ng serve`)**, в prod сборке — отдельная настройка (nginx и т.п.), но это вне рамок текущего шага.
3. **`environment.apiUrl = '/api'`** — единая точка, не хардкодить URL в сервисах.
4. **UUID — это `string`** в TS, никогда `number` / `object`.
5. **Даты — `string` (ISO-8601 с offset)**, `OffsetDateTime` на бэке. Не `Date` в интерфейсах.
6. **`ErrorResponse.code`** — из `tms-common` `ErrorCode`. В компонентах при необходимости специфичной реакции — `err.error.code`, но общий snackbar уже в interceptor.
7. **`PageResponse<T>`** — 1-в-1 с бэком (`content`, `totalElements`, `totalPages`, `number`, `size`, `first`, `last`).
8. **NgRx — функциональные effects** (`createEffect(..., { functional: true })`), `provideState` + `provideEffects` в route-level `providers` (lazy-загрузка стора вместе с фичей).
9. **`provideStore({})` в `app.config.ts`** — root store пустой, фичи добавляются через `provideState` в роутах.
10. **Иммутабельные поля в update-мапперах** — `projectId`/`createdById` (TestRun), `testRunId`/`testCaseId` (TestResult), `ownerId` (Project). В TS-типах `*UpdateRequest` их **нет**, в формах — дизейблим и не отправляем.
11. **`ErrorCode` enum пополняется первым** (Конспект 2 §3.1) — на фронте при появлении нового специфичного кода обновить `error-response.model.ts` (там просто `string`, но в switch-логике компонента — использовать константы).
12. **`ErrorResponse.message`** — для человека, показывается в snackbar. `code` — для логики.

---

## Резюме

- **Решения зафиксированы:** Angular 22 standalone, NgRx классический Store, Material default, Jasmine/Karma, `tms-frontend/` отдельно от Maven, dev-server proxy на `:8080`. CORS не трогаем.
- **Готово:** scaffolding, proxy, environment, модели `ErrorResponse`/`PageResponse`/`Project`, `error.interceptor`, `app.config.ts`, `app.routes.ts`, `main-layout`, полностью фича `Projects` (сервис + store + list + форма).
- **Дальше — шаг 5:** `TestRuns` (модели, сервис с `start/complete/abort`, store с actions/effects для переходов, list с кнопками по статусу, форма create/edit). Затем — шаг 6: `TestResults` (guard `IN_PROGRESS`, фильтр по `testRunId`, обработка `TEST_RESULT_ALREADY_EXISTS`). Затем — E2E через `audit_log` (§10).
- **Не блокирует:** Testcontainers (отложен, вернуться после фронта).
- **Известные правки к плану:** пути к стору в `project-list` и `project-form` — `../store/...`, а не `./store/...` (§6.9).