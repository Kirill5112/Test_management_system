# Конспект 6 (новый): Frontend — доступ по участникам проекта, IA и швы под авторизацию

> Фиксирует решения по дизайну фронта, принятые после успешного E2E-прогона (Projects → TestRuns → TestResults → complete → `audit_log`).
>
> Ключевая мысль: в домене **проект не существует в отрыве от участников**. Всё, что относится к проекту — его тест-наборы, кейсы, прогоны, результаты, баги — доступно только `ProjectMember`. Авторизация появится позже (Gateway + Spring Security, JWT), но фронт должен проектироваться так, чтобы её включение не потребовало переделки экранов. Поэтому сейчас закладываются **четыре шва**, которые позже наполняются реальными проверками без изменения шаблонов и маршрутов.

---

## 1. Резюме принятых решений

| # | Вопрос | Решение | Следствие для фронта |
|---|---|---|---|
| 1 | Домен доступа | Проект виден и управляем только через `ProjectMember` | Все проектные сущности живут под `/projects/:projectId` |
| 2 | Информационная архитектура | **Project-centric** (подтверждено) | Плоские `/test-runs` и `/test-results` удаляются |
| 3 | Кто управляет участниками | `owner` проекта + участники с `ProjectRole.MANAGER` | Capabilities учитывают owner-флаг и роль |
| 4 | Глобальный `ADMIN` | Вне MVP | Ветки «админ видит всё» не пишем |
| 5 | Правки бэкенда | Допускаются небольшие, **по согласованию с пользователем** | Каждый гэп оформляется как отдельный запрос на подтверждение |
| 6 | «Кто я» до авторизации | Константа `environment.devUserId` | Один сервис `CurrentUserService`, интерфейс не меняется после JWT |
| 7 | Авторизация (позже) | Gateway + Spring Security + JWT | Guards и capabilities уже готовы к enforcement |
| 8 | Слой проверки прав на клиенте | Один `ProjectContextStore` с capabilities | Никаких `user.role === ...` в компонентах |

---

## 2. Доменная модель доступа

```
User
 └── ProjectMember (projectId + userId, roleInProject)
      └── Project (ownerId, status)
           ├── TestSuite (projectId, parentSuiteId)
           │    └── TestCase (suiteId)
           ├── TestRun (projectId, createdById)
           │    └── TestResult (testRunId, testCaseId, executedById)
           └── BugReport (projectId, testResultId?, assigneeId, reporterId)
```

Правила, которые следуют из модели и должны отражаться в UI:

1. Список проектов = проекты, где пользователь участник (после enforcement — сервер отдаёт только их).
2. Наборы, кейсы, прогоны, результаты и баги **не имеют смысла вне проекта** — это не глобальные сущности.
3. Создавать/запускать прогоны и проходить кейсы может только участник проекта.
4. `assignee` бага и `executedById` результата — участники того же проекта.
5. `ownerId` проекта и `createdById` прогона/кейса — «кто создал», а не произвольный UUID.
6. Архивный проект (`status = ARCHIVED`) — отдельное условие для write-операций (правило фиксируется в capabilities; серверная проверка — гэп бэкенда).

Роли, доступные в коде:

- `UserRole`: `ADMIN`, `MANAGER`, `TESTER`, `DEVELOPER` — глобальная роль, в MVP используется только для будущего `ADMIN`, в правах проекта не участвует.
- `ProjectRole`: `MANAGER`, `TESTER`, `DEVELOPER` — роль внутри проекта, основа capabilities.
- `ProjectStatus`: `ACTIVE`, `ARCHIVED`.

---

## 3. Project-centric IA

### 3.1. Дерево маршрутов (целевое)

```
/projects                                  список доступных проектов
/projects/new                              создание
/projects/:projectId                       ProjectShell + ProjectContextStore
  /overview                                карточка проекта, статистика
  /settings                                редактирование (owner / MANAGER)
  /members                                 участники (owner / MANAGER)
  /suites                                  дерево наборов
  /suites/:suiteId                         набор + кейсы внутри
  /cases                                   все кейсы проекта (плоский список)
  /cases/new
  /cases/:caseId
  /runs                                    прогоны проекта
  /runs/new
  /runs/:runId                             деталь прогона (start/complete/abort)
  /runs/:runId/edit
  /runs/:runId/results                     результаты прогона
  /bugs                                    баги проекта
  /bugs/new
  /bugs/:bugId
/forbidden                                 403
/not-found                                 404
```

`/projects/:projectId` — обязательный сегмент для всех проектных фич. `projectId` доступен guard'у и компонентам **до** загрузки данных, поэтому позже проверка членства добавляется в одном месте.

### 3.2. Было → стало

| Сейчас | Станет | Причина |
|---|---|---|
| `/test-runs` | `/projects/:projectId/runs` | Прогон принадлежит проекту |
| `/test-runs/new` | `/projects/:projectId/runs/new` | `projectId` из URL, а не из формы |
| `/test-runs/:id` | `/projects/:projectId/runs/:runId` | Однозначный контекст |
| `/test-results?testRunId=` | `/projects/:projectId/runs/:runId/results` | Результат вне прогона не существует |
| пункт меню «Test Results» | убрать | Глобального экрана нет |
| пункт меню «Test Runs» | убрать | Прогоны открываются из проекта |

Сайдбар: `Projects` + `Administration` (секция Users, позже гейтится). Всё остальное — внутри проекта.

### 3.3. ProjectShell

Компонент-обёртка `ProjectShellComponent`:

- рендерит шапку проекта (key, name, status, owner) и локальную навигацию (Overview / Suites / Cases / Runs / Bugs / Members / Settings);
- предоставляет `ProjectContextStore` через route-level `providers`;
- содержит `<router-outlet />` для дочерних страниц;
- при `404` проекта — переход на `/not-found`, при `403` — на `/forbidden`.

Guard `projectContextGuard` (на `:projectId`): загружает `GET /projects/{projectId}`, кладёт в контекст. **Сегодня запрос всегда успешен; после enforcement сервер сам вернёт 403/404 не-участнику** — код guard'а не меняется.

---

## 4. Шов 1 — Project shell и вложенные маршруты

Файловая структура:

```
features/
  projects/
    projects.routes.ts            список + new
    project-shell/
      project-shell.component.ts
      project-context.store.ts
      project-context.guard.ts
    pages/                        overview, settings, members
  test-suites/
    suites.routes.ts
  test-cases/
    cases.routes.ts
  test-runs/
    test-runs.routes.ts           подмаршруты проекта
  test-results/
    test-results.routes.ts        /runs/:runId/results
  bug-reports/
    bug-reports.routes.ts
  users/                          Administration
```

Правило: feature-роуты проектных фич **не содержат** `projects/:projectId` — сегмент объявляется один раз в `projects.routes.ts`, дочерние фичи подключаются как `children`.

Сквозные параметры (`projectId`, `runId`, `suiteId`) — только из URL, не из состояния. Это делает ссылки, хлебные крошки и «поделиться ссылкой» корректными без доработок.

---

## 5. Шов 2 — `CurrentUserService`

```typescript
// core/auth/current-user.service.ts
@Injectable({ providedIn: 'root' })
export class CurrentUserService {
  readonly userId = signal<string>(environment.devUserId);

  isAuthenticated(): boolean { return true; }        // заглушка
  globalRole(): UserRole | null { return null; }     // заглушка, ADMIN вне MVP
}
```

```typescript
// environments/environment.ts
export const environment = {
  production: false,
  apiUrl: '/api',
  devUserId: '00000000-0000-0000-0000-000000000001',  // временная заглушка до JWT
} as const;
```

Правила:

1. **Поля «UUID пользователя» исчезают из форм.** `ownerId` при создании проекта, `createdById` прогона/кейса, `executedById` результата, `reporterId` бага берутся из `CurrentUserService`.
2. Сборка payload'ов централизуется в `core/api/*.service.ts` (или фабрике запросов), а не в компонентах. После перехода на JWT сервер будет брать id из токена — эти поля просто перестанут отправляться, меняется один файл на ресурс.
3. `userId` — `signal`, чтобы UI (например, «мои результаты») мог реактивно фильтровать без перезагрузки.
4. Никаких фейковых логинов, токенов и «войти как» в MVP-UI. Переключение пользователя для отладки — только через `environment.devUserId` + перезапуск dev-server.

---

## 6. Шов 3 — Capabilities на проект

`ProjectContextStore` — route-scoped сервис на signals (не NgRx-стор: это единичный объект контекста, а не коллекция сущностей).

```typescript
// features/projects/project-shell/project-context.store.ts
@Injectable()
export class ProjectContextStore {
  readonly project = signal<Project | null>(null);
  readonly myMembership = signal<ProjectMember | null>(null);

  readonly isOwner = computed(() => {
    const p = this.project();
    return !!p && p.ownerId === this.currentUser.userId();
  });

  readonly role = computed<ProjectRole | null>(() => this.myMembership()?.roleInProject ?? null);
  readonly isMember = computed(() => this.isOwner() || this.role() !== null);

  // --- capabilities (единственное место, где живут правила) ---
  readonly canViewProject      = computed(() => this.isMember());
  readonly canManageMembers    = computed(() => this.isOwner() || this.role() === 'MANAGER');
  readonly canEditProject      = computed(() => this.isOwner() || this.role() === 'MANAGER');
  readonly canManageRepository = computed(() => this.isMember());   // suites / cases
  readonly canManageRuns       = computed(() => this.isMember());
  readonly canExecuteResults   = computed(() => this.isMember());
  readonly canManageBugs       = computed(() => this.isMember());
  readonly canWrite            = computed(() => this.project()?.status === 'ACTIVE');
}
```

Сейчас провайдер возвращает «всё разрешено» (проект подгружается, membership — заглушка «участник»). После enforcement меняется **только реализация computed-сигналов**.

Правила использования:

1. Шаблоны спрашивают только `can*()`: `@if (ctx.canManageMembers()) { ... }`.
2. **Запрещено** проверять роли в компонентах (`role === 'MANAGER'`) и заводить локальные копии правил.
3. Доменное правило состояния прогона (`status === 'IN_PROGRESS'` для результатов) остаётся отдельным условием: `canEditResults = ctx.canExecuteResults() && run.status === 'IN_PROGRESS'`. Права и состояние не смешиваются в одну функцию.
4. Write-операции дополнительно требуют `canWrite()` (проект `ACTIVE`).

### 6.1. Черновая матрица прав (требует финального подтверждения при реализации)

| Действие | owner | MANAGER | TESTER | DEVELOPER |
|---|---|---|---|---|
| Смотреть проект и его сущности | ✔ | ✔ | ✔ | ✔ |
| Редактировать проект / участников | ✔ | ✔ | — | — |
| Управлять наборами и кейсами | ✔ | ✔ | ✔ | — |
| Создавать/вести прогоны | ✔ | ✔ | ✔ | — |
| Заполнять результаты | ✔ | ✔ | ✔ | — |
| Заводить/вести баги | ✔ | ✔ | ✔ | ✔ |

Ячейки вне «owner/MANAGER управляют участниками» (подтверждено) — рабочая гипотеза; при реализации уточняется одной правкой в `ProjectContextStore`.

---

## 7. Шов 4 — `ProjectMember` как фича

Экран `/projects/:projectId/members`:

- таблица: пользователь (username/email), `roleInProject`, действия;
- добавление: `UserPicker` + `ProjectRole`;
- смена роли: `mat-select` → `PUT /project-members/{projectId}/{userId}`;
- удаление: `DELETE /project-members/{projectId}/{userId}` (с подтверждением);
- кнопки видны по `ctx.canManageMembers()`.

Почему строим сейчас: это **данные, на которых будет стоять авторизация**, а не «ещё один CRUD». После включения JWT экран не переделывается — только оборачивается в capability.

Особенности контракта:

- `ProjectMemberResponse` = `{ projectId, userId, roleInProject }` — **без username/email**, поэтому список требует подстановки имён (см. гэп Б-3).
- ключ сущности составной (`projectId + userId`), а не `id`.
- `PROJECT_MEMBER_ALREADY_EXISTS` — ожидаемая ошибка при повторном добавлении, обрабатывается по `err.error.code`.

---

## 8. Пикеры вместо UUID-полей

Единый набор переиспользуемых компонентов в `shared/pickers/`:

| Пикер | Источник данных | Где используется |
|---|---|---|
| `UserPickerComponent` | `GET /users` (+ поиск, см. гэп Б-2) | участники проекта, assignee бага |
| `TestCasePickerComponent` | кейсы проекта (через suites, см. гэп Б-4) | форма результата |
| `ProjectPickerComponent` | `GET /projects` | не в MVP (проект берётся из URL) |

Правило: пикер всегда ограничен контекстом. `TestCasePicker` в форме результата показывает только кейсы проекта прогона; `UserPicker` для assignee — только участников проекта.

Текущий `testCaseId`-инпут в форме результата и `ownerId`-инпут в форме проекта — **временные**, удаляются в волнах 1–2.

---

## 9. Обработка 401/403/404

Расширение `errorInterceptor`:

- `401` → (после JWT) очистка токена и переход на `/login`; сейчас — snackbar;
- `403` → переход на `/forbidden` (кроме запросов, где 403 ожидаем и обрабатывается локально);
- `404` для `GET /projects/{id}` → `/not-found`.

Страницы `/forbidden` и `/not-found` создаются в волне 0 — дёшево и убирает «переделочный» долг.

Специфичные реакции (например, `TEST_RUN_INVALID_STATE` → перезагрузить прогон) остаются по `err.error.code` в эффектах.

---

## 10. Правила и инварианты

1. Любой проектный экран получает `projectId` из URL; глобальных списков прогонов/результатов нет.
2. Идентификаторы пользователя в запросах собираются из `CurrentUserService`, не из форм.
3. Права — только через `ProjectContextStore.can*()`. Роли в шаблонах не сравниваются.
4. Права (`can*`) и доменное состояние (`run.status`) — разные условия, комбинируются явно.
5. `assignee`/`executedById` — только участники проекта.
6. Route-level сторы сохраняются; контекст проекта — signals-сервис.
7. Иммутабельность: `ownerId`, `projectId`, `createdById`, `testRunId`, `testCaseId` в update не отправляются.
8. Ошибки — через интерсептор; точечная логика — по `code`.

---

## 11. Чего не делаем

| Антипаттерн | Почему |
|---|---|
| Клиентская фильтрация «только мои проекты» как замена серверу | Security theater: ложное чувство защиты, будет удалено. Список = ответ сервера |
| Фейковая авторизация (токены, login-форма) до решения по схеме | Схема уже выбрана (JWT в Gateway), но реализация — после бэкенда. Швов достаточно |
| `@if (user.role === 'TESTER')` в компонентах | Десятки мест для переделки; нарушает шов 3 |
| Глобальные кросс-проектные списки как основные экраны | В домене их нет; возможны позже как отчётность |
| Собственная RBAC-матрица на клиенте как источник истины | Источник истины — сервер; клиент лишь скрывает недоступное |
| Полный CRUD Users в основном меню | Секция `Administration`, гейтится позже |

---

## 12. План волн

| Волна | Содержание | Бэкенд |
|---|---|---|
| **0** | Project shell, вложенные маршруты, перенос Projects/TestRuns/TestResults, `CurrentUserService`, `ProjectContextStore` + capabilities-заглушка, `/forbidden`, `/not-found`, обновление сайдбара | Не нужен |
| **1** | `Users` (Administration) + `ProjectMembers` + `UserPicker`; удаление UUID-полей `ownerId`/`createdById`/`executedById` | **Б-1** (блокер), Б-2, Б-3 |
| **2** | `TestSuites` (дерево) + `TestCases` + `TestCasePicker` в форме результата | Б-4 (желательно) |
| **3** | `BugReports` + связка «failed result → bug», фильтры/сортировка, URL-состояние | Не нужен |
| **4** | Статистика прогона, UX-полировка (empty state, скелетоны, подтверждения), budget | Не нужен |
| **5** | Авторизация: login, JWT-интерсептор, guards, реальные capabilities | Spring Security + JWT |

Волна 0 — обязательна первой: перенос маршрутов после постройки четырёх фич — самая дорогая переделка.

---

## 13. Гэпы бэкенда

Каждый пункт — отдельный запрос на согласование перед реализацией.

| ID | Гэп | Влияние на фронт | Приоритет |
|---|---|---|---|
| **Б-1** | `ProjectMemberService.list` игнорирует `projectId`/`userId` и возвращает `findAll(pageable)` | Экран Members покажет участников всех проектов — **блокер волны 1** | Высокий |
| **Б-2** | `GET /users` без фильтров (`search`, `role`, `active`) и в формате сырого `Page` | Пикер пользователей тянет всех; нет поиска по username/email | Высокий |
| **Б-3** | `ProjectMemberResponse` не содержит username/email; batch-lookup отсутствует | Имена участников — N+1 запросов или пустые ячейки | Средний |
| **Б-4** | `GET /test-cases` фильтрует только по `suiteId`, нет `projectId` | Пикер кейсов: либо обход дерева suites, либо фильтр на сервере | Средний |
| **Б-5** | `ProjectService.create` не валидирует `ownerId` и не добавляет создателя в участники (TODO в коде) | После auth создатель может не иметь доступа к своему проекту | Высокий (к волне 5) |
| **Б-6** | `TestResultService.create` проверяет существование кейса, но не его принадлежность проекту прогона | Можно записать результат с кейсом чужого проекта | Средний |
| **Б-7** | `BugReport` не проверяет, что `assigneeId` — участник проекта | Можно назначить чужого | Низкий |
| **Б-8** | `GET /projects` не фильтруется по членству; нет 403 | После enforcement — «мои проекты» без правок фронта | К волне 5 |
| **Б-9** | `/users` и `/test-results` возвращают сырой `Page`, остальные — `PageResponse` | Две модели страниц на фронте (уже учтено) | Низкий |
| **Б-10** | Нет API `audit_log` (таблица пишется, эндпоинта нет) | Экран истории изменений невозможен | Низкий |
| **Б-11** | Архивный проект не блокирует write-операции | `canWrite()` на клиенте скрывает кнопки, сервер не защищает | Средний |

---

## 14. Как встроится авторизация (волна 5)

Без изменения экранов:

1. **JWT-интерсептор** — добавляет `Authorization: Bearer`, при `401` чистит сессию.
2. **`AuthService`** — login/logout, хранение токена; `CurrentUserService` начинает читать claims (`sub`, `role`).
3. **`ProjectContextStore`** — вместо заглушки: `myMembership` из `GET /project-members/{projectId}/{currentUserId}` (или из ответа сервера); `isOwner` — из `project.ownerId`.
4. **Guards** — `authGuard` (есть ли токен) и существующий `projectContextGuard` (403/404 → `/forbidden` / `/not-found`).
5. **Payload'ы** — `createdById`/`executedById`/`reporterId` перестают отправляться: сервер берёт из токена.
6. **Сервер** — `@PreAuthorize` по членству и `ProjectRole`; `GET /projects` отдаёт только доступные.

Ни один шаблон, маршрут или NgRx-экшен при этом не переписывается — меняются реализации четырёх швов.

---

## 15. Открытые пункты (уточнить при реализации)

1. Финальная матрица прав для `TESTER`/`DEVELOPER` (§6.1) — рабочая гипотеза.
2. Может ли `DEVELOPER` создавать прогоны или только работать с багами.
3. Поведение при `ARCHIVED`: полный read-only или разрешены баги.
4. Кто видит `/users` до появления `ADMIN` — все участники или только owner/MANAGER.
