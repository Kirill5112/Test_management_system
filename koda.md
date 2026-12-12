# koda.md — рабочая память по проекту TMS

> Личные заметки ассистента: карта репозитория, фактическое состояние кода, расхождения с `docs/v2`, известные баги фронта, команды. Источник истины по требованиям — `docs/v2/*.md` (**11 конспектов**; Конспект 6 — дизайн фронта: project-centric IA, доступ по участникам проекта, четыре шва под авторизацию; 7/8/9/10/11 — итоги волн 0/1/2/3/4). Здесь — то, что проверено в коде.

## 1. Что это за проект

TMS — система управления тестированием. Backend: Java 21 + Spring Boot 4.0.x (milestone) + Spring Cloud 2025.1.x, PostgreSQL 18, Kafka 4.0 (KRaft), Eureka + Gateway. Frontend: Angular 22 + Angular Material + NgRx (классический Store).

7 доменных сущностей: `User`, `Project`, `ProjectMember`, `TestSuite`, `TestCase` (repo-сервис) + `TestRun`, `TestResult`, `BugReport` (exec-сервис).

**Домен доступа:** проект не существует в отрыве от участников. Видеть/менять проект, его наборы, кейсы, прогоны, результаты и баги может только `ProjectMember`. Авторизации пока нет, но фронт проектируется под это правило (Конспект 6).

## 2. Карта репозитория

```
pom.xml                 — parent (com.example.tms:tms, packaging=pom, базовый пакет org.learn)
tms-common/             — DTO, enum'ы, ErrorCode, исключения, GlobalExceptionHandler, KafkaTopics, TestRunFinishedEvent
eureka-server/          — :8761
api-gateway/            — :8080, Spring MVC (`gateway-server-webmvc`); опционально раздаёт Angular из jar (профиль `with-frontend`)
test-repository-service — :8081, схема test_repository, пакет org.learn.testRepositoryService.*
test-execution-service  — :8082, схема test_execution, пакет org.learn.testExecutionService.*
tms-frontend/           — Angular 22, отдельный npm-проект (НЕ maven-модуль)
docker-compose.yml      — Postgres 18 (:5432), Kafka (:9092), Kafka UI (:8090)
docs/v1/, docs/v2/      — v2 актуальны (11 конспектов)
```

**Бэкенд рабочий.** Небольшие правки допускаются, но **только после согласования с пользователем** (список — §10). Основная работа — Angular-фронт.

## 3. Расхождения «документация ↔ код» (важно)

| В docs/v2 | Фактически в коде |
|---|---|
| пакеты `org.learn.repository.*` / `org.learn.execution.*` | `org.learn.testRepositoryService.*` / `org.learn.testExecutionService.*` |
| фронт: `features/projects/project-list/` | `features/projects/pages/` |
| фронт: zone-based CD | zoneless (нет `zone.js`, нет `provideZoneChangeDetection`) |
| фронт: тесты Jasmine/Karma | vitest + jsdom (`@angular/build:unit-test`) |
| `PageResponse` = `content,totalElements,totalPages,number,size,first,last` | record `content, page, size, totalElements, totalPages` |
| Angular Material theme `indigo-pink` подключена | prebuilt `indigo-pink.css` в `angular.json`; `styles.scss` — глобальные стили |
| фронт: плоские `/test-runs`, `/test-results?testRunId=` | **волна 0 выполнена:** `/projects/:projectId/runs`, `/projects/:projectId/runs/:runId/results` |
| пользователь определяется авторизацией | **волна 5, этап 4:** JWT (`localStorage['tms.auth']`) + `AuthService`/`CurrentUserService`; заглушка `devUserId` удалена |
| фронт: `test-suites/suites.routes.ts`, `test-cases/cases.routes.ts` | `test-suites/test-suites.routes.ts`, сторы — на pathless-родителе в `projects.routes.ts` (не внутри фичи) |

## 4. Фактический API-контракт (проверено в контроллерах)

Через Gateway: `/api/repository/**` и `/api/execution/**`, `StripPrefix=2`, дальше Eureka.

**Две разные формы страницы — главная ловушка для фронта:**

1. `PageResponse<T>` (`org.learn.dto`) → `{ content, page, size, totalElements, totalPages }`
   Используют: `/projects`, `/test-suites`, `/test-cases`, `/project-members`, `/test-runs`, `/bug-reports`.
2. Сырой Spring `Page<T>` → `{ content, totalElements, totalPages, number, size, first, last, pageable, ... }`
   Используют: `/test-results` (**обязателен `?testRunId=`**), `/users`.

**Серверные фильтры списков:**

| Endpoint | Фильтры | Примечание |
|---|---|---|
| `/projects` | `status` | по членству не фильтруется (Б-8) |
| `/test-suites` | `projectId`, `parentSuiteId` | **работает (Б-12 закрыт 03.12.2026):** derived-запросы |
| `/test-cases` | `projectId`, `suiteId` | **работает (Б-4/Б-13 закрыты 03.12.2026):** приоритет у `projectId`; фронт не слать оба сразу |
| `/project-members` | `projectId`, `userId` | **работает (Б-1 закрыт 01.12.2026):** derived-запросы по `id.projectId`/`id.userId` |
| `/test-runs` | `projectId`, `status` | ок |
| `/test-results` | `testRunId` (обязателен), `status` | ок; статистика — `GET /test-results/summary?testRunId=` (Б-15, `RunSummaryResponse`) |
| `/bug-reports` | `projectId`, `status`, `severity`, `assigneeId`, `reporterId` | ок |
| `/users` | — | нет `search`/`role`/`active` (Б-2) |

**`ErrorResponse`** (`NON_NULL`): `{ timestamp, status, error, code, message, path, details }`. `code` — из `ErrorCode` (18 значений: `*_NOT_FOUND`, `PROJECT_KEY_EXISTS`, `USERNAME_ALREADY_EXISTS`, `EMAIL_ALREADY_EXISTS`, `TEST_RESULT_ALREADY_EXISTS`, `TEST_RUN_INVALID_STATE`, `REPOSITORY_UNAVAILABLE`, `PROJECT_MEMBER_ALREADY_EXISTS`, `TEST_SUITE_INVALID_PARENT`, `TEST_CASE_INVALID_SUITE`, `BUG_ASSIGNEE_NOT_PROJECT_MEMBER`).

**DTO, важные для фронта:**
- `TestRunResponse`: `id, projectId, name, description, status, environment, buildVersion, startedAt, finishedAt, createdById, createdAt, updatedAt`.
- `TestRunCreateRequest`: `projectId, name, description, environment, buildVersion, createdById`. `TestRunUpdateRequest`: только `name, description, environment, buildVersion`.
- `TestResultResponse`: `id, testRunId, testCaseId, status, comment, actualResult, durationMs, executedById, executedAt, createdAt, updatedAt`.
- `TestResultCreateRequest`: `testRunId, testCaseId, status, comment, actualResult, durationMs, executedById`. Update — то же без `testRunId/testCaseId`.
- `ProjectResponse`: `id, key, name, description, ownerId, status, createdAt, updatedAt`.
- `ProjectMemberResponse`: `projectId, userId, roleInProject` (**без username/email** → Б-3). Ключ составной, не `id`.
- `TestSuiteResponse`: `id, projectId, parentSuiteId, name, description, position, createdAt, updatedAt`. `TestSuiteUpdateRequest` — без `projectId`.
- `TestCaseResponse`: `id, suiteId, title, description, preconditions, steps[], expectedResult, priority, type, status, createdById, createdAt, updatedAt`. `TestCaseUpdateRequest` — без `suiteId`/`createdById`; перемещение — `TestCaseMoveRequest {suiteId}` → `PATCH /test-cases/{id}/suite` (`400 TEST_CASE_INVALID_SUITE` — чужой проект).
- `BugReportResponse`: `id, testResultId, projectId, title, description, status, severity, priority, assigneeId, reporterId, resolvedAt, createdAt, updatedAt`.
- `BugReportCreateRequest`: `testResultId?, projectId, title, description, severity, priority, assigneeId?, reporterId`.
- `UserResponse`: `id, username, email, firstName, lastName, role, active, createdAt, updatedAt` (без `passwordHash`).
- `UserCreateRequest`: `username, email, password, firstName, lastName, role, active`. `UserUpdateRequest` — без пароля. `ChangePasswordRequest`: `password`. `DELETE /users/{id}` = деактивация.

**Enum'ы (tms-common):** `UserRole {ADMIN, MANAGER, TESTER, DEVELOPER}`, `ProjectRole {MANAGER, TESTER, DEVELOPER}`, `ProjectStatus {ACTIVE, ARCHIVED}`, `TestRunStatus`, `TestResultStatus`, `TestCaseType/Status/Priority`, `BugStatus/Severity/Priority`.

**Бизнес-правила:** `TestRun` CREATED→IN_PROGRESS→COMPLETED (+`finishedAt` + Kafka `TestRunFinished`); ABORTED из CREATED/IN_PROGRESS; update/delete только в CREATED. `TestResult` create/update/delete — только при прогоне IN_PROGRESS (`409 TEST_RUN_INVALID_STATE`). `TestRunFinished.summary.total` включает SKIPPED. `ProjectService.create` не валидирует `ownerId` и не добавляет создателя в участники (TODO в коде → Б-5). `BugReport`: статусы не валидируются по переходам; `resolvedAt` = `now()` при RESOLVED/CLOSED и **обнуляется** в остальных (переоткрытие) — проверено кодом 04.12.2026; `testResultId`/`projectId`/`reporterId` неизменяемы в PUT; `assigneeId` обязан быть участником проекта (`400 BUG_ASSIGNEE_NOT_PROJECT_MEMBER`, закрыт 05.12.2026).

## 5. Состояние фронта

### 5.1. Сделано

1. Сборка зелёная: Material 22 без `@angular/animations`; prebuilt `indigo-pink`, Roboto + Material Icons, глобальные стили.
2. `app.spec.ts` — zoneless-реальность; `npm test -- --watch=false` — 2/2 passed.
3. Мёртвые extension-less файлы `test.run.*` / `test.result.*` удалены.
4. Пагинация унифицирована: `PageResponse<T>` (`page`-стиль) и `SpringPage<T>` (`number`-стиль); `projects.reducer` пишет `page: page.page`; сервисы используют `environment.apiUrl`.
5. Сторы `testRuns` и `testResults` — route-level `provideState`; root store пустой.
6. Фича `test-results` достроена (reducer/effects/selectors/routes/list + диалог); кнопки только при `IN_PROGRESS`.
7. `project-list` — убран неиспользуемый импорт `projectsAdapter`.
8. **E2E пройден вручную:** Projects → TestRuns (start) → TestResults (create/edit/delete) → complete → read-only → запись `TestRunFinished` в `test_repository.audit_log`.
9. **Волна 0 (Конспект 6) выполнена:** `ProjectShellComponent`, вложенные маршруты `/projects/:projectId/{overview,settings,runs,runs/new,runs/:runId,runs/:runId/edit,runs/:runId/results}`, `projectContextGuard` (+ `projectEditGuard`), плоские `/test-runs` и `/test-results` удалены.
10. `CurrentUserService` + `environment.devUserId`; payload'ы (`ownerId`, `createdById`, `executedById`) собираются в `core/api/*.service.ts`; UUID-поля убраны из форм.
11. `ProjectContextStore` (signals): capabilities + `canWrite()` по `ACTIVE`; **membership — реальный** `GET /project-members/{projectId}/{userId}` через `loadMembership()` из guard'а (волна 1), шаблоны используют только `can*()`.
12. Сайдбар: Projects + Administration (Users disabled); страницы `/forbidden`, `/not-found`; интерсептор: 403 → `/forbidden`, 403/404 проекта отдаются guard'у.
13. **Волна 0 протестирована пользователем вручную (28.11.2026) — успешно:** project-centric IA, deep links, шапка shell'а, полный цикл прогона, `ARCHIVED` → read-only, создание без UUID в формах.
14. **Волна 1 реализована (01.12.2026):** фича `users` (`/administration/users`: список/форма/диалог смены пароля, SpringPage, деактивация = `active:false` без удаления); фича `project-members` (`/projects/:projectId/members`: составной ключ `${projectId}:${userId}`, просмотр для любого участника (`canViewMembers`), добавление/роль/удаление — только `canManageMembers`, owner без кнопки удаления, обход Б-3 через `UserService.getById` + кэш); `UserPickerComponent` (shared/pickers, CVA, `excludedUserIds`, size:100 + локальный фильтр, TODO Б-2); guard просмотра `projectMembersGuard` (в волне 2 переименован в `projectViewGuard`); заглушка MANAGER убрана; тихий 404 membership в интерсепторе; Users включён в сайдбар. Экран участников и capabilities задействованы в ручном E2E волны 2.
15. **Волна 2 (TestSuites + TestCases + TestCasePicker) реализована и протестирована (03.12.2026):** бэкенд Б-12/Б-13/Б-4/Б-14; экран `/projects/:projectId/suites` (дерево `MatTreeFlatDataSource`, создание корневых и дочерних наборов, переименование, удаление с каскадом); экраны кейсов `/projects/:projectId/cases` (список, создание, `:caseId`, `:caseId/edit`, `FormArray` шагов, перестановка значениями без `removeAt/insert`); `TestCasePickerComponent` (CVA, `projectId`, `excludedTestCaseIds`, локальный фильтр) заменён UUID-инпут в форме результата; сторы `testSuites` и `testCases` на pathless-родителе; `projectViewGuard` на всех проектных экранах; пункт Suites в shell, ссылки Suites/All cases в Overview.
16. **Волна 3 (BugReports) реализована и протестирована (05.12.2026):** бэкенд — правка `BugReportService.applyResolvedAt` (сброс `resolvedAt` при статусе вне RESOLVED/CLOSED, переоткрытие больше не хранит старую дату) + `ProjectMemberClient.checkMembership` (Б-7 закрыт); экран `/projects/:projectId/bugs` — **состояние списка целиком в query params** (`status`, `severity`, `assignee`, `mine`, `sort`, `page`, `size`): компонент читает `route.queryParamMap` и меняет URL только через `router.navigate(..., {replaceUrl: true})`, поэтому deep link/F5/«Назад» работают бесплатно; серверная сортировка через `MatSort` (колонки = поля сущности); форма `new`/`:bugId/edit` (status только при правке); детали `:bugId` со ссылкой на прогон результата; `ProjectMemberPickerComponent` (CVA, только участники проекта — фронт + бэкенд проверяют); `UserDirectoryService` — кэш профилей (обход Б-3, используется и пикером, и списком, и деталями); кнопка «Report bug» у FAILED-результата → `/bugs/new?testResultId=` с предзаполнением заголовка из названия кейса и описания из `actualResult`/`comment`. Пункт Bugs в shell (после Runs) и ссылка в Overview.
17. **Волна 4 (статистика прогона + UX-полировка + budget) реализована (06.12.2026):** бэкенд Б-15 — `RunSummaryResponse {total, passed, failed, blocked, skipped}` в `tms-common`, `TestResultService.summary` (5× `count*`), `GET /test-results/summary?testRunId=` (объявлен до `/{id}`); `RunSummaryService` + `RunSummaryComponent` (полоса распределения, «Passed X of Y (Z %)», чипы) — карточка на деталях прогона (перезагрузка на start/complete/abort) и на экране результатов (после диалога и `deleteSuccess`); Overview — 4 счётчика через `size:1` + `totalElements`; `ConfirmService` вместо 9 нативных `confirm()`; `EmptyStateComponent` на 9 экранах; `ListSkeletonComponent` + shimmer в `styles.scss` вместо спиннеров на 10 экранах; `TestCaseDirectoryService` (название кейса в результатах и в плашке формы бага) и `UserDirectoryService` (Created by / Executed by / Owner / Created by в кейсе); `chipClass()` + классы `.chip-*` в 6 экранах; `NotificationService` (snackbar) на success-actions runs/results/bugs, `test-run.effects` переведён на функциональные; `TmsTitleStrategy` → «TMS · <title>»; budget initial 800 kB / 1.2 MB — сборка без warning (753.83 kB).
18. **Волна 5, этап 4 (фронт-авторизация) реализован и протестирован (09.12.2026):** `AuthService` (signals `token`/`user`, `isAuthenticated` по `exp`, `hydrate()` из `localStorage['tms.auth']` с очисткой протухшего/битого токена, `login`/`register`/`logout`); `authInterceptor` (Bearer на всё кроме `/repository/auth/login|register`, стоит первым — `withInterceptors([authInterceptor, errorInterceptor])`); `errorInterceptor`: 401 → `logout()` + `/login?returnUrl=`, 401/409 на auth-эндпоинтах молча отдаются форме, 403 → `/forbidden`; `authGuard` (→ `/login?returnUrl`) + `adminGuard` (→ `/forbidden`); страницы `/login` и `/register` в `features/auth/` вне `MainLayout` (Material card, reactive forms, UI на английском, авто-логин после регистрации, `returnUrl` только внутренний путь); маршруты login/register объявлены **до** layout-маршрута; `CurrentUserService` — обёртка над `AuthService`, `environment.devUserId` удалён; identity-поля убраны из всех create/update payload'ов (`ownerId`, `createdById`, `executedById`, `reporterId`) и из типов; `ProjectContextStore`: `canManageRepository`/`canManageRuns`/`canExecuteResults` = owner|MANAGER|TESTER, `canManageBugs` = любой участник; `MainLayout`: username + роль + logout, Administration только для `ADMIN`; 8 unit-тестов `AuthService` (hydrate валидный/протухший/битый/пустой, login, register, logout) — `npm test` 10/10, `npm run build` 756.59 kB без warning. **Ручной E2E по чек-листу §6 пройден 09.12.2026.**
19. **UI на Gateway (этапы 1–4 плана «UI на Gateway и изоляция портов») реализованы (12.12.2026), ждут ручной проверки:** в `api-gateway/pom.xml` — свойства `frontend.dir`/`frontend.dist`/`node.version`/`npm.version`/`skip.frontend` и opt-in профиль `with-frontend` (`frontend-maven-plugin` 1.15.1: install node+npm → `npm ci` → `npm run build --configuration production`; `maven-resources-plugin` копирует `tms-frontend/dist/tms-frontend/browser` → `target/classes/static` на `process-classes`); новый `config/SpaWebConfig` — SPA-fallback на `static/index.html` для путей без расширения, кроме `/api/**` и `/actuator/**` (файл с точкой → честный 404); в `application.yml` — `spring.web.resources.add-mappings=false` (чтобы не было двойного обработчика `/**`); `SecurityConfig` — `auth`-эндпоинты + `/actuator/health` + `/error` → `permitAll`, `/actuator/**` → `denyAll`, `/api/**` → `authenticated`, остальное (статика/SPA) → `permitAll`. Проверено: `mvn -Pwith-frontend -pl api-gateway -am clean package` — BUILD SUCCESS, в jar есть `BOOT-INF/classes/static/{index.html,main-*.js,styles-*.css}`; runtime на jar — `GET /` и `GET /projects/abc/runs` → `200 text/html`, `/api/repository/projects` без токена → `401`, `/actuator/gateway/routes` → закрыт. Docker-изоляция (этапы 5–7 плана) ещё **не** сделана.

### 5.2. Что осталось / известно

- Ручной E2E волны 5 (чек-лист §6) выполнен 09.12.2026 — успешно: редирект на `/login`, регистрация с авто-логином, owner в Members с `MANAGER`, DEVELOPER read-only + создание бага, чужой проект → `/forbidden`, архив → 409, подмена токена → `/login?returnUrl`, поддельный `X-User-Id` игнорируется.
- Старые проекты (созданы до волны 5 с `ownerId = environment.devUserId`) не видны никому — backfill owner→member сознательно не делался.
- Ручной E2E волны 3 выполнен 05.12.2026: найден и исправлен единственный баг — `[routerLink]="[b.id,'edit']"` в деталях бага давал `/bugs/:id/:id/edit` (404); теперь `['./edit']`. Статус бага меняется в форме правки (в создании его нет — сервер сам ставит OPEN). Удаление `TestResult` не трогает баг: `testResultId` остаётся, ссылка на прогон просто исчезает (404 в `loadRunId` гасится).
- `Settings` не управляет участниками — для этого есть отдельный экран `Members` (волна 1).
- Авторизация работает: JWT выдаёт repository-service (`/api/repository/auth/{login,register}`), Gateway валидирует и пробрасывает `X-User-Id`/`X-User-Role`; фронт хранит сессию в `localStorage['tms.auth']`, `CurrentUserService` — обёртка над `AuthService`.
- **Гидрация — вариант A (согласовано для MVP):** при старте проверяется только `exp` локально, `/auth/me` не вызывается. Смена роли/деактивация применяется при следующей загрузке приложения или по 401 от сервера; выданный токен живёт до 8 ч (гэп Б-16 — нет отзыва).
- Capabilities `ProjectContextStore` по матрице волны 5: DEVELOPER read-only для наборов/кейсов/прогонов/результатов, баги — любой участник; `ARCHIVED` — полный read-only (сервер отвечает `409 PROJECT_ARCHIVED`).
- Effects: все фичи на функциональных эффектах (волна 4 унифицировала `test-runs`).
- `npm run build`: budget initial поднят до 800 kB / 1.2 MB (волна 4), сборка без warning; факт — 756.59 kB.
- UI-тексты местами на английском; подтверждения — через `ConfirmService` (нативных `confirm()` не осталось).
- UI из jar Gateway (профиль `with-frontend`): `localStorage['tms.auth']` привязан к origin — переход `:4200` → `:8080` сбрасывает сессию, нужен повторный логин (не баг). `dist/` покрыт `.gitignore`; `target/frontend` (скачанный Node) — внутри `target/`, тоже игнорируется.
- **Любой inject-able класс в `core/`/`shared/` обязан иметь `@Injectable`**: сервис без декоратора падает `NullInjectorError` только в рантайме (экран пустой), `tsc`/`ng build` это не ловят — так в волне 4 «сломался» `ConfirmService` (исправлено 06.12.2026).
- `steps[]` в JSONB: `order` проставляется как `index + 1` при отправке. Перестановка в UI — обмен значений через `patchValue` (без `removeAt/insert`, который ломает привязку `formControlName` в Angular 22).

## 6. Правила, которые соблюдаем

**Frontend**
- Только относительные `/api/...` через dev-proxy на `:8080`. Никогда `:8081`/`:8082`.
- Standalone components, `@if`/`@for` (не `*ngIf`/`*ngFor`), Material default.
- UUID — `string`, даты — ISO-8601 строки (не `Date`).
- NgRx: actions через `createActionGroup`, entity adapter, feature-store в route-level `providers`.
- Ошибки показывает интерсептор; специфичная реакция — по `err.error.code`.
- Иммутабельные поля не отправляются в update: `ownerId`, `projectId`, `createdById`, `testRunId`, `testCaseId`.
- **Project-centric IA:** проектные сущности живут под `/projects/:projectId/**`; глобальных списков прогонов/результатов нет. Сквозные id — только из URL.
- **Права — только через `ProjectContextStore.can*()`**. Сравнение ролей в шаблонах запрещено. Права (`can*`) и доменное состояние (`run.status`) — разные условия.
- **Идентификаторы пользователя** (`ownerId`, `createdById`, `executedById`, `reporterId`) ставит **сервер** из JWT; фронт их в payload не передаёт. `CurrentUserService` — только для UI/фильтров и `isOwner`.
- Ввод UUID пользователя/кейса — только через пикеры, ограниченные контекстом проекта.
- Клиентская фильтрация «только мои проекты» как замена серверу запрещена (security theater).

**Backend (правки — только по согласованию)**
- `ErrorCode` — единый источник кодов; новые коды сначала в enum.
- Entity плоские, связи — скалярный `UUID`, без `@ManyToOne`.
- `OffsetDateTime`, `ddl-auto: validate`, схему меняет только Flyway.
- Схема согласована в трёх местах: `hikari.schema` = `hibernate.default_schema` = `flyway.schemas`/`default-schema`.
- Feign: `contextId` обязателен, пути без `/api`, `catch FeignException.NotFound` до `FeignException`.

## 7. Команды

Node/npm **не в PATH** терминала. Префикс в каждой команде:
```powershell
$env:PATH = "C:\Users\Kirill\AppData\Roaming\fnm\node-versions\v24.22.3\installation;" + $env:PATH
```

```powershell
```powershell
# фронт (workdir = tms-frontend)
npm run build          # проверка компиляции
npm test -- --watch=false
npm start              # http://localhost:4200 (dev-server + proxy на :8080)

# бэкенд
docker compose up -d
mvn -q clean install
curl -s http://localhost:8080/api/repository/actuator/health
curl -s http://localhost:8080/api/execution/actuator/health

# Gateway как единая точка входа (UI + API на :8080)
mvn -Pwith-frontend -pl api-gateway -am clean package   # ~2 мин: скачает node/npm в target/frontend, npm ci + ng build
java -jar api-gateway/target/api-gateway-0.0.1-SNAPSHOT.jar
# → http://localhost:8080 — UI из jar; deep links (/projects/:id/runs) отдаёт SPA-fallback
# фронт не нужен для сборки: -Dskip.frontend=true (собирает gateway без Angular)
```

`frontend-maven-plugin` качает Node сам (PATH не нужен); `mvn clean` удаляет `target/frontend` → повторная закачка. Версии `node.version`/`npm.version` в `api-gateway/pom.xml` держать синхронно с `tms-frontend/.node-version` и `packageManager`.
```

Запуск сервисов — IDEA Compound `TMS-All` (Eureka → Gateway → Repo → Exec, пауза 10–15 c).

## 8. Известные «на потом»

- Testcontainers IT скипаются: Docker Desktop 4.99 vs Testcontainers 1.20.4 (лечится обновлением до 1.21.x). Не блокирует фронт.
- `JAVA_TOOL_OPTIONS=-Dfile.encoding=IBM866` в env — портит кириллицу в логах Maven.
- Авторизация сделана: **Gateway + Spring Security + JWT** (этапы 1–3); дальше — отзыв токенов (Б-16), затем Micrometer/Prometheus/Grafana/Tracing.

## 9. План работ (фронт, волны)

| Волна | Содержание | Бэкенд |
|---|---|---|
| **0** | **выполнено и протестировано:** Project shell, вложенные маршруты, перенос Projects/TestRuns/TestResults, `CurrentUserService`, `ProjectContextStore` + capabilities-заглушка, `/forbidden`, `/not-found`, сайдбар | не нужен |
| **1** | **выполнено и протестировано (01.12.2026):** `Users` (Administration) + `ProjectMembers` + `UserPicker`; реальный membership в `ProjectContextStore` | Б-1 закрыт; обходы Б-2/Б-3 |
| **2** | **выполнено и протестировано (03.12.2026):** `TestSuites` (дерево) + `TestCases` (список/форма/деталь) + `TestCasePicker` (замена UUID-инпута); сторы на pathless-родителе; `projectViewGuard` | Б-12/Б-13/Б-4/Б-14 закрыты |
| 3 | **реализовано и протестировано (05.12.2026):** `BugReports` (список с URL-состоянием, форма, детали) + «failed result → bug» + `ProjectMemberPicker` + `UserDirectoryService` | не нужен (одна правка `resolvedAt`, Б-7 закрыт `ProjectMemberClient`) |
| 4 | **реализовано (06.12.2026):** статистика прогона (`RunSummaryComponent` на прогоне и результатах, счётчики Overview), `ConfirmService`, empty state, скелетоны, имена вместо UUID, статус-чипы, snackbar, заголовки вкладок, budget 800 kB | Б-15 закрыт (`GET /test-results/summary`) |
| 5 | **этапы 1–3 (бэкенд) и этап 4 (фронт) реализованы; ручной E2E по чек-листу §6 пройден 09.12.2026:** `AuthService`, `authInterceptor`, `authGuard`/`adminGuard`, `/login` + `/register`, capabilities по матрице, logout, Administration только для ADMIN | Gateway + Spring Security + JWT |

Волна 0 обязательна первой: перенос маршрутов после постройки четырёх фич — самая дорогая переделка. **Волна 4 ждёт ручного E2E по чек-листу Конспекта 11 §11.2. Волна 5 закрыта; следующая — отзыв токенов (Б-16), затем observability.**

## 10. Гэпы бэкенда (каждый — отдельный запрос на согласование)

| ID | Гэп | Приоритет |
|---|---|---|
| Б-1 | `ProjectMemberService.list` игнорирует `projectId`/`userId` → `findAll(pageable)` | **закрыт 01.12.2026** |
| Б-2 | `GET /users` без `search`/`role`/`active`, сырой `Page` | высокий |
| Б-3 | `ProjectMemberResponse` без username/email, нет batch-lookup | средний (фронт обходит `UserDirectoryService` с кэшем, волна 3) |
| Б-4 | `GET /test-cases` без `projectId` (только `suiteId`) | **закрыт 03.12.2026** (JPQL `findAllByProjectId`) |
| Б-5 | `ProjectService.create` не валидирует `ownerId`, не добавляет создателя в участники | **закрыт 09.12.2026** (этап 1: owner из токена + авто-строка `MANAGER` в `project_members`) |
| Б-6 | `TestResultService.create` не проверяет принадлежность кейса проекту прогона | средний |
| Б-7 | `BugReport` не проверяет, что `assigneeId` — участник проекта | **закрыт 05.12.2026** (`ProjectMemberClient.checkMembership` → `400 BUG_ASSIGNEE_NOT_PROJECT_MEMBER`) |
| Б-8 | `GET /projects` не фильтруется по членству, нет 403 | **закрыт 09.12.2026** (`findAccessible` + `requireMember`) |
| Б-9 | `/users` и `/test-results` — сырой `Page` вместо `PageResponse` | низкий |
| Б-10 | Нет API `audit_log` (таблица пишется) | низкий |
| Б-11 | `ARCHIVED` проект не блокирует write на сервере | **закрыт 09.12.2026** (`requireActive` → `409 PROJECT_ARCHIVED` в repo и exec) |
| Б-12 | `/test-suites` игнорирует `projectId`/`parentSuiteId` | **закрыт 03.12.2026** |
| Б-13 | `/test-cases` игнорирует `suiteId` | **закрыт 03.12.2026** |
| Б-14 | Нет перемещения кейса между наборами | **закрыт 03.12.2026** (PATCH /{id}/suite) |
| Б-15 | Нет серверной агрегации статистики прогона (клиенту пришлось бы качать все результаты) | **закрыт 06.12.2026** (`RunSummaryResponse` + `GET /test-results/summary?testRunId=`, 5× `count*`) |
| Б-16 | Нет отзыва выданных JWT: деактивация/смена роли применяются только по истечении токена (≤ 8 ч) или при перезагрузке фронта (вариант A) | средний (следующая волна: `users.token_version` + `GET /auth/introspect` + кэш в Gateway, либо refresh-токены) |

## 11. Швы под авторизацию (реализованы в волне 5; детали — Конспект 6)

1. **Project shell + `projectContextGuard`** — после enforcement код не менялся: 403/404 приходят с сервера.
2. **`CurrentUserService`** — обёртка над `AuthService` (профиль из JWT/`localStorage`); интерфейс стабилен с волны 0.
3. **`ProjectContextStore`** — единственное место правил: `isOwner`, `role`, `isMember`, `can*()`. Capabilities по матрице волны 5.
4. **`ProjectMember` как фича** — данные, на которых стоит авторизация (сервер проверяет членство на каждом запросе).

Плюс: `authInterceptor` (Bearer), `authGuard`/`adminGuard`, 401 → `/login?returnUrl=`, payload без `ownerId`/`createdById`/`executedById`/`reporterId`.