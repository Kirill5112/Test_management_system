# Конспект 7 (новый): Frontend — волна 0 реализована, фактическая структура и контракты

> Фиксирует **фактическое состояние фронта** после реализации волны 0 Конспекта 6. Волна 0 выполнена и протестирована вручную 28.11.2026 (project-centric IA, deep links, полный цикл прогона, `ARCHIVED` → read-only, формы без UUID).
>
> Назначение документа: чтобы следующие волны (1–5) не переоткрывали уже принятые решения и не расходились с кодом. Требования — Конспект 6, здесь — то, что реально в репозитории.

---

## 1. Резюме: требование → статус → где в коде

| Требование Конспекта 6 | Статус | Где |
|---|---|---|
| Project-centric IA (`/projects/:projectId/**`) | выполнено | `features/projects/projects.routes.ts` |
| Плоские `/test-runs`, `/test-results?testRunId=` удалены | выполнено | `app.routes.ts` |
| `ProjectShellComponent` + `ProjectContextStore` на маршруте | выполнено | `features/projects/project-shell/` |
| `projectContextGuard` с 403/404 | выполнено | `project-context.guard.ts` |
| `CurrentUserService` + `environment.devUserId` | выполнено | `core/auth/current-user.service.ts` |
| Payload'ы без UUID пользователя, сборка в сервисах | выполнено | `core/api/*.service.ts` |
| Capabilities-заглушка в `ProjectContextStore` | выполнено (заглушка «MANAGER») | `project-context.store.ts` |
| `/forbidden`, `/not-found` | выполнено | `core/pages/` |
| Сайдбар: Projects + Administration (Users отключён) | выполнено | `layout/main-layout/main-layout.component.ts` |
| Ошибки: 403 → `/forbidden`, 404 проекта → `/not-found` | выполнено | `core/interceptors/error.interceptor.ts` |
| Шов 4 — `ProjectMember` как фича | **не начато** (волна 1) | — |
| `/members`, `/suites`, `/cases`, `/bugs` | **не начато** (волны 1–3) | — |

---

## 2. Фактическая структура фронта

```
tms-frontend/src/app/
  app.config.ts            provideRouter, provideHttpClient(withInterceptors([errorInterceptor])),
                           provideStore({}) — root store пустой, devtools
  app.routes.ts            MainLayout → /projects, /forbidden, /not-found, ** → not-found
  core/
    api/
      http-params.util.ts  toHttpParams(obj) — пропускает undefined/null/''
      project.service.ts
      test-run.service.ts
      test-result.service.ts
    auth/
      current-user.service.ts
    interceptors/
      error.interceptor.ts
    models/
      error-response.model.ts
      page.model.ts           SpringPage<T>  (number-стиль)
      page-response.model.ts  PageResponse<T> (page-стиль)
      project.model.ts
      project-member.model.ts  ProjectRole, ProjectMember (пока не используется)
      test-run.model.ts
      test-result.model.ts
      user.model.ts            UserRole, User (пока не используется)
    pages/
      forbidden.component.ts
      not-found.component.ts
  features/
    projects/
      projects.routes.ts
      project-shell/
        project-shell.component.ts
        project-context.store.ts
        project-context.guard.ts
      pages/
        project-list.component.ts
        project-form.component.ts       (только создание)
        project-overview.component.ts
        project-settings.component.ts   (редактирование + удаление)
      store/projects.{actions,reducer,effects,selectors}.ts
    test-runs/
      test-runs.routes.ts
      pages/test-run-list|form|detail.component.ts
      store/test-run.{actions,reducer,effects,selectors}.ts
    test-results/
      test-results.routes.ts
      pages/test-result-list.component.ts, test-result-form-dialog.component.ts
      store/test-result.{actions,reducer,effects,selectors}.ts
  layout/main-layout/main-layout.component.ts
```

`shared/` пока отсутствует — появится в волне 1 под `shared/pickers/user-picker/`.

---

## 3. Маршруты и провайдеры

### 3.1. Дерево (реализовано)

```
/projects                                    ProjectListComponent
/projects/new                                ProjectFormComponent (создание)
/projects/:projectId                         ProjectShellComponent   [projectContextGuard, providers: ProjectContextStore]
  /overview                                  ProjectOverviewComponent
  /settings                                  ProjectSettingsComponent [projectEditGuard]
  /runs                                      TestRunListComponent    [provideState testRuns]
  /runs/new                                  TestRunFormComponent
  /runs/:runId/edit                          TestRunFormComponent
  /runs/:runId/results                       TestResultListComponent [provideState testResults]
  /runs/:runId                               TestRunDetailComponent
/forbidden                                   ForbiddenComponent
/not-found                                   NotFoundComponent
**                                           redirectTo /not-found
```

`/projects/:projectId` без дочернего сегмента → `redirectTo: 'overview'` (`pathMatch: 'full'`).

### 3.2. Правила маршрутизации, которые уже работают

1. Сегмент `projects/:projectId` объявлен **один раз** в `projects.routes.ts`; фичи монтируются как `children`/`loadChildren` и не содержат его.
2. Route-level сторы: `projects` — на корне `projects`, `testRuns` — на `runs`, `testResults` — на `:runId/results`. Контекст проекта — **signals-сервис**, не NgRx.
3. Порядок важен: `:runId/edit` и `:runId/results` объявлены **до** `:runId`, иначе `edit`/`results` матчатся как `runId`.
4. `TEST_RESULTS_ROUTES` экспортирует `path: ':runId/results'` и вставляется в `TEST_RUN_ROUTES` через spread.
5. Сквозные id — только из URL: `projectId` — `route.paramMap`/`ProjectContextStore`, `runId` — `route.paramMap`.

### 3.3. Guard'ы

```ts
// project-context.guard.ts
projectContextGuard  // GET /projects/{id} → ctx.setProject(project); 403 → /forbidden, 404 → /not-found
projectEditGuard     // ctx.canEditProject() ? true : /forbidden
```

Важно: `projectContextGuard` возвращает `Observable<true | UrlTree>`; `ProjectContextStore` инжектится из route-level `providers` (Angular 22: guard выполняется в environment-injector маршрута).

`projectContextGuard` уже содержит короткое замыкание: если `ctx.project()?.id === projectId` — запрос не повторяется (переходы внутри shell'а не дёргают API).

---

## 4. Шов 2 — «кто я» и сборка payload

```ts
// environments/environment.ts
export const environment = {
  production: false,
  apiUrl: '/api',
  devUserId: '00000000-0000-0000-0000-000000000001',
} as const;

// core/auth/current-user.service.ts
@Injectable({ providedIn: 'root' })
export class CurrentUserService {
  readonly userId = signal<string>(environment.devUserId);
  isAuthenticated(): boolean { return true; }        // заглушка
  globalRole(): UserRole | null { return null; }     // заглушка
}
```

Правило, которое соблюдается в коде: **компонент не собирает payload с UUID пользователя**. Сервисы подставляют сами:

| Сервис | Метод | Что подставляет |
|---|---|---|
| `ProjectService` | `create(input: ProjectCreateInput)` | `ownerId = currentUser.userId()` |
| `TestRunService` | `create(projectId, input: TestRunCreateInput)` | `projectId`, `createdById` |
| `TestResultService` | `create(testRunId, input)` | `testRunId`, `executedById` |
| `TestResultService` | `update(id, input)` | `executedById` |

Input-типы объявлены через `Omit<>` от request-моделей:
`ProjectCreateInput`, `TestRunCreateInput`, `TestResultCreateInput`, `TestResultUpdateInput`.
Это гарантирует на уровне типов, что форма не сможет отправить UUID.

**Требование к среде:** `devUserId` должен быть реальным `users.id`. Бэкенд валидирует `createdById` прогона и `executedById` результата (`USER_NOT_FOUND`). Для создания проекта не критично — `ProjectService.create` `ownerId` не проверяет (гэп Б-5).

---

## 5. Шов 3 — `ProjectContextStore` (capabilities)

`features/projects/project-shell/project-context.store.ts`, `@Injectable()` без `providedIn` — живёт на маршруте `:projectId`.

```text
readonly project      = signal<Project | null>
readonly myMembership = signal<ProjectMember | null>
readonly projectId    = computed(() => project()?.id ?? null)

isOwner   = computed(() => project()?.ownerId === currentUser.userId())
role      = computed(() => myMembership()?.roleInProject ?? null)
isMember  = computed(() => isOwner() || role() !== null)

canViewProject      = isMember
canManageMembers    = isOwner || role === 'MANAGER'
canEditProject      = isOwner || role === 'MANAGER'
canManageRepository = isMember
canManageRuns       = isMember
canExecuteResults   = isMember
canManageBugs       = isMember
canWrite            = project()?.status === 'ACTIVE'
```

Текущая заглушка: `setProject(project)` записывает `myMembership = { projectId, userId: devUserId, roleInProject: 'MANAGER' }`.
Следствие: на любом проекте все capabilities `true`, кроме `canWrite` (зависит от `ACTIVE`/`ARCHIVED`).

**Волна 1 заменяет только заполнение `myMembership`** (реальный `GET /project-members/{projectId}/{userId}`), сами computed-сигналы и шаблоны не меняются.

Правила, уже соблюдённые в шаблонах:
1. Сравнений ролей нет — только `can*()`.
2. Права и доменное состояние комбинируются явно:
   `canEdit = canExecuteResults() && canWrite() && run.status === 'IN_PROGRESS'`.
3. Write-действия прогонов: `canManage = canManageRuns() && canWrite()`.

---

## 6. Шов 1 — `ProjectShellComponent`

- Шапка: `key` (бейдж), `name`, `status` (chip).
- Локальная навигация: **Overview**, **Runs**, **Settings** (Settings скрыт при `!canEditProject()`).
- `<router-outlet />` для дочерних страниц.
- Suites / Cases / Bugs / Members появятся в своих волнах — добавляются в эту же навигацию под `can*()`.

`ProjectOverviewComponent` — карточка проекта (`key, name, status, description, ownerId, createdAt, updatedAt`) + notice для `ARCHIVED` + быстрые ссылки.
`ProjectSettingsComponent` — единственное место редактирования/удаления проекта: форма `name/description/status`, `key` — `disable()` + иммутабелен в payload; после `updateSuccess` → `ctx.setProject(project)`; после `deleteSuccess` → `/projects`.

`ProjectListComponent` — только просмотр: колонки `key`, `name` (ссылка на `/projects/:id/overview`), `status`. Кнопки edit/delete убраны из списка: права проверяются только в контексте проекта.

---

## 7. Обработка ошибок

`errorInterceptor` (функциональный, `provideHttpClient(withInterceptors([...]))`):

| Условие | Поведение |
|---|---|
| `GET /api/repository/projects/{uuid}` + 403/404 | пробрасывает ошибку **без** snackbar и навигации — решение принимает `projectContextGuard` |
| любой 403 | `navigateByUrl('/forbidden')` (если ещё не там) |
| остальное | snackbar с `body.message` (fallback: «Сервер недоступен» / «Ошибка {status}») |

Причина исключения для `GET /projects/{id}`: интерсептор отрабатывает **до** `catchError` в guard'е, поэтому без исключения пользователь получил бы и snackbar, и двойную навигацию.

Точечная логика по-прежнему в эффектах — по `err.error.code` (`TEST_RUN_INVALID_STATE`, `PROJECT_MEMBER_ALREADY_EXISTS` и т.п.).

---

## 8. Отклонения от Конспекта 6 (осознанные)

| В Конспекте 6 | В коде | Причина |
|---|---|---|
| `/projects/:projectId/settings` — редактирование | так и есть; **плюс** удаление проекта перенесено из списка в Settings | права на удаление проверяются в контексте, а не по `ownerId` в списке |
| `/members` в навигации shell | нет, появится в волне 1 | нет фичи и API (Б-1) |
| `ProjectShell` навигация: Overview/Suites/Cases/Runs/Bugs/Members/Settings | только Overview/Runs/Settings | ссылки на несуществующие маршруты не рендерим |
| `setProject(project)` из guard'а | `setProject` пишет membership-заглушку | волна 1 заменит на реальный запрос |
| `CurrentUserService.isAuthenticated()` → `true` | так и есть | авторизации нет (волна 5) |

Открытые пункты Конспекта 6 (§15) остаются открытыми: финальная матрица прав `TESTER`/`DEVELOPER`, поведение `ARCHIVED` (сейчас — read-only для прогонов/результатов, проект при этом редактируется), кто видит `/users` до появления `ADMIN`.

---

## 9. Проверки

| Проверка | Результат |
|---|---|
| `npx tsc -p tsconfig.app.json --noEmit` | чисто |
| `npm run build` | успешно; warning `budget initial` 743 kB > 500 kB (известный, не ошибка) |
| `npm test -- --watch=false` | 2/2 passed |
| Ручной E2E (пользователь, 28.11.2026) | deep links, шапка shell'а, создание проекта/прогона без UUID, полный цикл прогона, `ARCHIVED` → read-only, `/not-found` |

---

## 10. Подводные камни, найденные при реализации

1. **`devUserId` должен существовать в `users`.** Иначе создание прогона/результата → `USER_NOT_FOUND` (валидация `createdById`/`executedById`).
2. **Route-level `providers` + functional guard.** `ProjectContextStore` доступен в `projectContextGuard` только потому, что объявлен в `providers` того же маршрута `:projectId`; вынос в `providedIn: 'root'` сломает изоляцию между проектами.
3. **Интерсептор + guard.** Ошибку `GET /projects/{id}` нужно пропускать «тихо», иначе двойная навигация и лишний snackbar.
4. **Порядок маршрутов.** `:runId/edit` и `:runId/results` — до `:runId`.
5. **`Omit<>` вместо отдельных DTO.** Input-типы защищают формы от возврата UUID-полей.
6. **NgRx-типизация.** `Store.dispatch` в Angular 22 / NgRx 22 даёт «страшные» ошибки `CreatorsNotAllowedCheck` в LSP при передаче объекта action'а; `tsc` при этом проходит. Не «лечить» приведением типов.
7. **Effects не унифицированы:** `projects`/`test-results` — функциональные, `test-runs` — класс. Новый код писать функциональными.
8. **zoneless.** Никакого `ChangeDetectorRef`/`zone.js`; состояние — signals/async pipe.

---

## 11. Что дальше

Волна 1 (Users + ProjectMembers + UserPicker). Гэп **Б-1 согласован** пользователем 28.11.2026.
План реализации для агента-исполнителя: `docs/v2/frontend_plans/Волна 1 — Users, ProjectMembers, UserPicker.md`.
