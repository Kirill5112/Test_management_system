# koda.md — рабочая память по проекту TMS

> Личные заметки ассистента: карта репозитория, фактическое состояние кода, расхождения с `docs/v2`, известные баги фронта, команды. Источник истины по требованиям — `docs/v2/*.md` (5 конспектов). Здесь — то, что проверено в коде.

## 1. Что это за проект

TMS — система управления тестированием. Backend: Java 21 + Spring Boot 4.0.x (milestone) + Spring Cloud 2025.1.x, PostgreSQL 18, Kafka 4.0 (KRaft), Eureka + Gateway. Frontend: Angular 22 + Angular Material + NgRx (классический Store).

7 доменных сущностей: `User`, `Project`, `ProjectMember`, `TestSuite`, `TestCase` (repo-сервис) + `TestRun`, `TestResult`, `BugReport` (exec-сервис).

## 2. Карта репозитория

```
pom.xml                 — parent (com.example.tms:tms, packaging=pom, базовый пакет org.learn)
tms-common/             — DTO, enum'ы, ErrorCode, исключения, GlobalExceptionHandler, KafkaTopics, TestRunFinishedEvent
eureka-server/          — :8761
api-gateway/            — :8080, WebFlux-only (без starter-web!)
test-repository-service — :8081, схема test_repository, пакет org.learn.testRepositoryService.*
test-execution-service  — :8082, схема test_execution, пакет org.learn.testExecutionService.*
tms-frontend/           — Angular 22, отдельный npm-проект (НЕ maven-модуль)
docker-compose.yml      — Postgres 18 (:5432), Kafka (:9092), Kafka UI (:8090)
docs/v1/, docs/v2/      — v2 актуальны (сжатая версия v1)
```

**Backend сейчас рабочий — не трогать** (по указанию пользователя). Дальнейшая работа — только Angular-фронт.

## 3. Расхождения «документация ↔ код» (важно)

| В docs/v2 | Фактически в коде |
|---|---|
| пакеты `org.learn.repository.*` / `org.learn.execution.*` | `org.learn.testRepositoryService.*` / `org.learn.testExecutionService.*` |
| фронт: `features/projects/project-list/` | `features/projects/pages/` |
| фронт: zone-based CD | zoneless (нет `zone.js`, нет `provideZoneChangeDetection`) |
| фронт: тесты Jasmine/Karma | vitest + jsdom (`@angular/build:unit-test`) |
| `PageResponse` = `content,totalElements,totalPages,number,size,first,last` | record `content, page, size, totalElements, totalPages` |
| Angular Material theme `indigo-pink` подключена | prebuilt `indigo-pink.css` подключена в `angular.json`; `styles.scss` — глобальные стили |

## 4. Фактический API-контракт (проверено в контроллерах)

Через Gateway: `/api/repository/**` и `/api/execution/**`, `StripPrefix=2`, дальше Eureka.

**Две разные формы страницы — главная ловушка для фронта:**

1. `PageResponse<T>` (`org.learn.dto`) → `{ content, page, size, totalElements, totalPages }`
   Используют: `/projects`, `/test-suites`, `/test-cases`, `/project-members`, `/test-runs`, `/bug-reports`.
2. Сырой Spring `Page<T>` → `{ content, totalElements, totalPages, number, size, first, last, pageable, ... }`
   Используют: `/test-results` (**обязателен `?testRunId=`**), `/users`.

**`ErrorResponse`** (`NON_NULL`): `{ timestamp, status, error, code, message, path, details }`. `code` — из `ErrorCode` (16 значений: `*_NOT_FOUND`, `PROJECT_KEY_EXISTS`, `USERNAME_ALREADY_EXISTS`, `EMAIL_ALREADY_EXISTS`, `TEST_RESULT_ALREADY_EXISTS`, `TEST_RUN_INVALID_STATE`, `REPOSITORY_UNAVAILABLE`, `PROJECT_MEMBER_ALREADY_EXISTS`, `TEST_SUITE_INVALID_PARENT`).

**DTO, важные для фронта:**
- `TestRunResponse`: `id, projectId, name, description, status, environment, buildVersion, startedAt, finishedAt, createdById, createdAt, updatedAt` — совпадает с `test-run.model.ts`.
- `TestRunCreateRequest`: `projectId, name, description, environment, buildVersion, createdById`. `TestRunUpdateRequest`: только `name, description, environment, buildVersion`.
- `TestResultResponse`: `id, testRunId, testCaseId, status, comment, actualResult, durationMs, executedById, executedAt, createdAt, updatedAt`.
- `TestResultCreateRequest`: `testRunId, testCaseId, status, comment, actualResult, durationMs, executedById`. Update — то же без `testRunId/testCaseId`.
- `ProjectResponse`: `id, key, name, description, ownerId, status, createdAt, updatedAt`.
- `UserResponse`: `id, username, email, firstName, lastName, role, active, createdAt, updatedAt` (без `passwordHash`).

**Бизнес-правила:** `TestRun` CREATED→IN_PROGRESS→COMPLETED (+`finishedAt` + Kafka `TestRunFinished`); ABORTED из CREATED/IN_PROGRESS; update/delete только в CREATED. `TestResult` create/update/delete — только при прогоне IN_PROGRESS (`409 TEST_RUN_INVALID_STATE`). `TestRunFinished.summary.total` включает SKIPPED.

## 5. Состояние фронта (собран, фичи Projects/TestRuns/TestResults готовы)

### 5.1. Что починено/сделано

1. Сборка зелёная: `provideAnimationsAsync()` убран (Material 22 не требует `@angular/animations`); prebuilt-тема `indigo-pink` подключена в `angular.json`, Roboto + Material Icons — в `index.html`, глобальные стили — в `styles.scss`.
2. `app.spec.ts` приведён к zoneless-реальности: `provideRouter([])`, проверка создания и наличия `<router-outlet>`; `npm test -- --watch=false` — 2/2 passed.
3. Мёртвые extension-less файлы `test.run.*` / `test.result.*` удалены.
4. Пагинация унифицирована:
   - `core/models/page-response.model.ts` → `PageResponse<T> { content, page, size, totalElements, totalPages }` (repo/exec, `/test-runs`).
   - `core/models/page.model.ts` → `SpringPage<T> { content, totalElements, totalPages, number, size, first, last }` (`/test-results`, `/users`).
   - `projects.reducer` пишет `page: page.page`, обновляет `totalElements` на create/delete.
   - `TestRunService`/`TestResultService` используют `environment.apiUrl`.
5. `testRuns` store перенесён из root в route-level `provideState`; root store пустой. `test-results` — аналогично.
6. Фича `test-results` достроена: reducer/effects/selectors/routes/list + `test-result-form-dialog`; маршрут `/test-results?testRunId=...` включён; кнопки create/edit/delete показываются только при `IN_PROGRESS` (статус грузится через `TestRunService.getById`), при других статусах — read-only.
7. `project-list` — убран неиспользуемый импорт `projectsAdapter`.

### 5.2. Что осталось / известно

- Нет фичи `Users` — `ownerId` / `createdById` / `executedById` по-прежнему вводятся UUID-строками.
- Effects: `projects`/`test-results` — функциональные, `test-runs` — класс `@Injectable()` (работает; можно унифицировать позже).
- `npm run build` выдаёт warning по budget initial (741 kB > 500 kB) — не ошибка; при необходимости поднять budget в `angular.json`.
- E2E ещё не прогонялся (нужен живой backend + Gateway).

## 6. Правила, которые соблюдаем

**Frontend**
- Только относительные `/api/...` через dev-proxy на `:8080`. Никогда `:8081`/`:8082`.
- Standalone components, `@if`/`@for` (не `*ngIf`/`*ngFor`), Material default.
- UUID — `string`, даты — ISO-8601 строки (не `Date`).
- NgRx: actions через `createActionGroup`, entity adapter, feature-store в route-level `providers`.
- Ошибки показывает интерсептор; специфичная реакция — по `err.error.code`.
- Иммутабельные поля не отправляются в update: `ownerId` (Project), `projectId`/`createdById` (TestRun), `testRunId`/`testCaseId` (TestResult).

**Backend (не менять без явной просьбы)**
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
# фронт (workdir = tms-frontend)
npm run build          # проверка компиляции
npm start              # http://localhost:4200 (нужен живой Gateway)

# бэкенд
docker compose up -d
mvn -q clean install                      # все модули
curl -s http://localhost:8080/api/repository/actuator/health
curl -s http://localhost:8080/api/execution/actuator/health
```

Запуск сервисов — IDEA Compound `TMS-All` (Eureka → Gateway → Repo → Exec, пауза 10–15 c).

## 8. Известные «на потом»

- Testcontainers IT написаны, но скипаются: Docker Desktop 4.99 vs Testcontainers 1.20.4 (лечится обновлением до 1.21.x). Не блокирует фронт.
- `JAVA_TOOL_OPTIONS=-Dfile.encoding=IBM866` в env — портит кириллицу в логах Maven.
- Roadmap после фронта: JWT в Gateway + `@PreAuthorize`, затем Micrometer/Prometheus/Grafana/Tracing.

## 9. Ближайший план работ (фронт)

Сделано: сборка, тема, тесты, удаление мёртвых файлов, унификация пагинации, `test-results`, route-level сторы.

Осталось:
1. E2E-проверка: Projects → TestRuns (start) → TestResults (create/edit/delete) → complete → `audit_log` в БД.
2. (опц.) Фича `Users` + `mat-select` вместо UUID-полей.
3. (опц.) Унифицировать effects `test-runs` на функциональные; поднять budget в `angular.json`.
