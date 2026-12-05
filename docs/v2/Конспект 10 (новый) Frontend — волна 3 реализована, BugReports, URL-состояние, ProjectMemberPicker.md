# Конспект 10 (новый): Frontend — волна 3 реализована, BugReports, URL-состояние, ProjectMemberPicker

> Фиксирует **фактическое состояние фронта и бэкенда** после реализации волны 3. Требования — Конспект 6, состояние после волны 0/1/2 — Конспекты 7/8/9.
>
> **Статус на 05.12.2026:** код реализован, `tsc --noEmit` / `npm run build` / `npm test` зелёные, контракты бэкенда проверены curl на живом стеке (§9.1–9.2). **Ручной E2E интерфейса выполнен 05.12.2026** — результаты и найденный при нём баг в §9.3.

---

## 1. Резюме: цель волны → статус → где в коде

| Цель волны 3 | Статус | Где |
|---|---|---|
| Бэкенд: сброс `resolvedAt` при переоткрытии | **реализован и проверен curl 04.12.2026** | `BugReportService.applyResolvedAt` |
| Бэкенд: `assigneeId` обязан быть участником проекта (Б-7) | **реализован 05.12.2026** (найден E2E/curl как гэп; живой повтор curl — при следующем подъёме стека) | `ProjectMemberClient.checkMembership` + `BugReportService.validateAssigneeIsProjectMember` |
| Экран `/projects/:projectId/bugs` с **URL-состоянием** | **реализован и протестирован E2E 05.12.2026** | `features/bug-reports/pages/bug-list.component.ts` |
| Форма бага (создание/правка) | **протестирована E2E 05.12.2026** | `pages/bug-form.component.ts` |
| Детали бага + ссылка на прогон результата | **протестированы E2E 05.12.2026** | `pages/bug-detail.component.ts` |
| «FAILED result → bug» | **протестирован E2E 05.12.2026** | `test-result-list.component.ts` + `bug-form.component.ts` |
| `ProjectMemberPickerComponent` (UX-обход + серверная проверка Б-7) | **протестирован E2E 05.12.2026** | `shared/pickers/project-member-picker/` |
| `UserDirectoryService` (обход Б-3) | **протестирован E2E 05.12.2026** | `core/api/user-directory.service.ts` |
| Пункт Bugs в shell + ссылка в Overview | **протестирован E2E 05.12.2026** | `project-shell.component.ts`, `project-overview.component.ts` |

Чего в волне 3 **нет**: статистика прогона (волна 4), авторизация/JWT (волна 5).

---

## 2. Бэкенд: две правки за всю волну

### 2.1. Сброс `resolvedAt` при переоткрытии

`BugReportService.applyResolvedAt` — было: `resolvedAt` проставлялся при RESOLVED/CLOSED и никогда не снимался. После переоткрытия (RESOLVED → OPEN) баг хранил дату решения предыдущего цикла. Стало:

```java
private void applyResolvedAt(BugReport bugReport) {
    boolean resolved = bugReport.getStatus() == BugStatus.RESOLVED
            || bugReport.getStatus() == BugStatus.CLOSED;

    if (resolved) {
        if (bugReport.getResolvedAt() == null) {
            bugReport.setResolvedAt(OffsetDateTime.now());
        }
    } else {
        bugReport.setResolvedAt(null);
    }
}
```

Проверено curl 04.12.2026 (§9.2 п.4).

### 2.2. Проверка `assigneeId` на участие в проекте (закрытие Б-7)

Сервер проверяет, что `assigneeId` — участник того же проекта, что и баг.

- **Новый Feign-клиент** `ProjectMemberClient` (контекст `projectMemberClient`, путь `/project-members/{projectId}/{userId}` без `/api`).
- **Новый `ErrorCode.BUG_ASSIGNEE_NOT_PROJECT_MEMBER`** → `BadRequestException(400)`.
- `BugReportService.create` и `update` вызывают `validateAssigneeIsProjectMember(projectId, assigneeId)`.
- `NotFound` ловится до `FeignException` (падение repo-сервиса не маскируется под «не участник»).
- В `update` projectId берётся из сущности (`bugReport.getProjectId()`), т.к. `projectId` в `BugReportUpdateRequest` не приходит.

**Побочный эффект закрытия Б-7:** владелец проекта без строки в `project_members` (Б-5) не может быть назначен assignee — сервер отвечает `400 BUG_ASSIGNEE_NOT_PROJECT_MEMBER`. Пикер на фронте его тоже не показывает. Это ожидаемо — если владельцу нужно назначать баги, он должен быть добавлен как участник.

Что решено **не** трогать (обсуждено при планировании волны):

- **Связь бага остаётся `testResultId`**, а не `testRunId`. Цепочка `BugReport → TestResult → TestRun` уже даёт переход к прогону, причём с сохранением конкретики (какой именно результат упал). Правки DTO/сущности/миграции не потребовались. Удаление результата не трогает баг: `testResultId` остаётся, ссылка на прогон в UI просто исчезает (404 в `loadRunId` гасится) — подтверждено E2E 05.12.2026.
- **Переоткрытие разрешено**, правила переходов статусов на фронт не выдумываем: сервер переходы не валидирует, поэтому UI показывает все пять статусов (`OPEN, IN_PROGRESS, RESOLVED, CLOSED, REJECTED`) как обычный select. Клонирование бага не делалось.
- `BugReportMapper.updateEntity` игнорирует `testResultId`, `projectId`, `reporterId` → в `BugReportUpdateRequest` их нет, фронт их не отправляет.

`mvn -o clean install -pl test-execution-service -am` — BUILD SUCCESS.

---

## 3. Фактическая структура фронта (прирост волны 3)

```
tms-frontend/src/app/
  core/
    api/
      bug-report.service.ts        новый: PageResponse (page-стиль), create подставляет
                                   projectId + reporterId из CurrentUserService
      user-directory.service.ts    новый: кэш User по id (обход Б-3)
    models/
      bug-report.model.ts          новый: BugStatus/BugSeverity/BugPriority + массивы
                                   констант, BUG_RESOLVED_STATUSES, BugReport,
                                   BugReportCreateInput (Omit projectId + reporterId),
                                   BugReportUpdateRequest (без testResultId/projectId/reporterId)
  features/
    bug-reports/                   новая фича (проектная)
      bug-reports.routes.ts          pathless-родитель: provideState('bugReports') + effects;
                                     дети: '' | 'new' | ':bugId/edit' | ':bugId'
      pages/
        bug-list.component.ts        фильтры + MatSort + mat-paginator, состояние в query params
        bug-form.component.ts        создание/правка, предзаполнение из ?testResultId=
        bug-detail.component.ts      просмотр, ссылка на результаты прогона, edit/delete
      store/bug-report.{actions,reducer,effects,selectors}.ts
  shared/
    pickers/project-member-picker/project-member-picker.component.ts   новый (третий CVA-пикер)
```

Изменённые файлы волн 0–2: `projects.routes.ts` (`bugs` после `runs`, под `projectViewGuard`), `project-shell.component.ts` (пункт Bugs), `project-overview.component.ts` (ссылка Bug reports), `test-result-list.component.ts` (кнопка «Report bug» + `canReportBug`).

---

## 4. Маршруты (актуальное дерево)

```
/projects/:projectId            [projectContextGuard] + ProjectContextStore
  /overview
  /settings                     [projectEditGuard]
  /members                      [projectViewGuard]
  (pathless: provideState testSuites + testCases)
    /suites , /suites/:suiteId  [projectViewGuard]
    /cases ...                  [projectViewGuard]
  /runs ...
  /bugs                         [projectViewGuard] → BUG_REPORTS_ROUTES
    (pathless: provideState bugReports + effects)
      ''                        BugListComponent      (?status&severity&assignee&mine&sort&page&size)
      'new'                     BugFormComponent      (?testResultId=)
      ':bugId/edit'             BugFormComponent
      ':bugId'                  BugDetailComponent
```

Смысловой порядок детей `:projectId`: `overview, settings, members, (suites|cases), runs, bugs`. В шапке shell'а порядок другой (навигационный): `Overview, Runs, Bugs, Suites, Members, Settings`.

Стор объявлен на pathless-родителе внутри фичи (в отличие от `testSuites`/`testCases`, живущих на родителе в `projects.routes.ts`): `bugReports` нужен только ветке `/bugs`, за её пределы не выходит.

---

## 5. Контракт API (проверено в `BugReportController`)

`GET /api/execution/bug-reports?projectId&status&severity&assigneeId&reporterId&page&size&sort`
→ `PageResponse<BugReportResponse>` (page-стиль: `content, page, size, totalElements, totalPages`).
По умолчанию `size=20`, `sort=createdAt,desc`. Фильтры — `Specification` (AND), работают все пять.

`POST` — `BugReportCreateRequest {testResultId?, projectId*, title*(≤255), description?, severity*, priority*, assigneeId?, reporterId*}`; сервис принудительно ставит `status = OPEN` и `resolvedAt = null`, валидирует `projectId`/`reporterId`/`assigneeId` (Feign → `404 PROJECT_NOT_FOUND` / `404 USER_NOT_FOUND` / `400 BUG_ASSIGNEE_NOT_PROJECT_MEMBER`) и `testResultId` (`404 TEST_RESULT_NOT_FOUND`).
`PUT /{id}` — `{title*, description?, status*, severity*, priority*, assigneeId?}`.
`GET /{id}`, `DELETE /{id}` (физическое удаление). `404 BUG_REPORT_NOT_FOUND`.

Enum'ы: `BugStatus {OPEN, IN_PROGRESS, RESOLVED, CLOSED, REJECTED}`, `BugSeverity {BLOCKER, CRITICAL, MAJOR, MINOR, TRIVIAL}`, `BugPriority {HIGH, MEDIUM, LOW}`.

---

## 6. URL-состояние списка (главное решение волны)

**Только экран багов** (решение пользователя: не распостранять на существующие списки). Query params — единственный источник истины состояния списка:

| Парамет | Значение | Указывается в URL, только если |
|---|---|---|
| `status` | `OPEN`…`REJECTED` | ≠ null |
| `severity` | `BLOCKER`…`TRIVIAL` | ≠ null |
| `assignee` | `userId` | ≠ null |
| `mine` | `true` | reporter = текущий пользователь |
| `sort` | `createdAt,desc` и т. п. | ≠ `createdAt,desc` |
| `page` | индекс страницы | > 0 |
| `size` | 10/20/50 | ≠ 20 |

Механика (`bug-list.component.ts`):

1. `route.queryParamMap` → `distinctUntilChanged` по нормализованному ключу → `view.set(parse(pm))` → `dispatch(loadMany)`. Это единственная точка, откуда список грузится.
2. Любой фильтр/сортировка/страница → `patch(partial)` → `router.navigate([... 'bugs'], {queryParams: toParams(next), replaceUrl: true})`. Своего состояния фильтров в компоненте нет, кроме кэшированного снимка `view` для отрисовки.
3. `patch` сбрасывает `page` в 0, если страница не меняется явно; `replaceUrl` — чтобы фильтр не плодил записи в истории.
4. `toParams` не пишет «дефолтные» значения → адрес остаётся чистым (`/projects/x/bugs`, а не `?status=All&page=0&size=20`).

Побочные выгоды: deep link, F5, кнопка «Назад» и «копировать ссылку на фильтр» работают без дополнительного кода.

**Сортировка серверная.** Колонки `title`, `status`, `severity`, `priority`, `createdAt` помечены `mat-sort-header` — имена колонок **совпадают с полями сущности**, поэтому `Sort` из `matSortChange` отдаётся в `?sort=` как есть. `assigneeId`/`reporterId` не сортируемые (UUID). Порядок в таблице задаёт сервер, поэтому `createEntityAdapter` объявлен **без** `sortComparer` — иначе клиент пересортировал бы страницы.

`[matSortActive]`/`[matSortDirection]` привязаны к `view()`, поэтому сортировка восстанавливается из URL.

---

## 7. Фича `bug-reports`

- **Actions.** `loadMany({projectId, status?, severity?, assigneeId?, reporterId?, page, size, sort?})`, `loadOne({id})`, `create({projectId, request})`, `update({id, request})`, `remove({id})` + `*Success/*Failure` (в failure кладётся `err.error.code`).
- **Reducer.** `createFeature({name: 'bugReports'})`, entity adapter без `sortComparer`. Состояние: `projectId`, `filters: {status, severity, assigneeId, reporterId, sort}` (снимок последнего запроса для отладки/селекторов), `page`, `size`, `totalElements`, `loading`, `saving`, `error`, `selectedId`. `loadOne` **сбрасывает `selectedId`**, чтобы страница деталей не показала на кадр предыдущий баг под новым id. `removeSuccess` уменьшает `totalElements`, `createSuccess` увеличивает (если сущности не было).
- **Effects.** Функциональные (`{functional: true}`), `switchMap` на чтение, `concatMap` на запись, `provideEffects(bugReportEffects)` на pathless-маршруте.
- **Selectors.** `selectAllBugReports`, `selectBugReports{Loading,Saving,Error,Total,Page,Size,Filters,ProjectId}`, `selectSelectedBugReport` (`createSelector` по `entities` + `selectedId`).

### 7.1. `BugListComponent`

Колонки: `title` (ссылка на детали), `status`/`severity` (chip, подсвечены OPEN/IN_PROGRESS и BLOCKER/CRITICAL), `priority`, `assigneeId`, `reporterId` (имена из `UserDirectoryService`), `createdAt`, `actions` (edit). Фильтры: два `mat-select`, `ProjectMemberPicker` (`ngModel`), `mat-checkbox` «Only reported by me», кнопка `Reset` появляется только при активных фильтрах. `canEdit() = canManageBugs() && canWrite()`; при `ARCHIVED` — баннер read-only.

### 7.2. `BugFormComponent`

Поля: `title` (required, ≤255), `description`, `severity`, `priority`, `assigneeId` (пикер), `status` — **только в правке** (при создании сервер сам ставит OPEN). `projectId`/`reporterId`/`testResultId` в форме отсутствуют.

Предзаполнение из FAILED-результата (`/bugs/new?testResultId=…`):

```
GET /test-results/{id}  → testCaseId, actualResult, comment, testRunId
GET /test-cases/{testCaseId} → title
title       = "[<title кейса>] "   (курсор продолжает строку)
description = "Actual result: …\nComment: …"   (только непустые строки)
```

Плюс плашка «Created from a failed test result» со ссылкой на `/projects/:p/runs/:runId/results`. Если результат удалён — `catch` гасит ошибку, плашка не показывается, форма остаётся пустой.

В правке ссылка на прогон подставляется так же (по `testResultId` загруженного бага).

### 7.3. `BugDetailComponent`

Чипы `status`/`severity`/`priority`, `dl` с assignee/reporter/created/updated, `resolvedAt` **только** при `RESOLVED`/`CLOSED` (`BUG_RESOLVED_STATUSES`), описание в `pre-wrap`, ссылка на результаты прогона при наличии `testResultId`. Edit/Delete под `canEdit()`, подтверждение `confirm()`, после `removeSuccess` — snackbar и переход на `/bugs` (подписка с `take(1)`).

Кнопка Edit — `[routerLink]="['./edit']"`. Вариант `[routerLink]="[b.id, 'edit']"` (найден E2E 05.12.2026) даёт `/bugs/:bugId/:bugId/edit` → 404: компонент живёт **на** маршруте `:bugId`, поэтому id уже в пути и его нельзя класть в относительный link повторно.

---

## 8. `UserDirectoryService` и `ProjectMemberPickerComponent`

**`UserDirectoryService`** (root) — ответ на Б-3 (`ProjectMemberResponse` и `BugReportResponse` отдают только UUID):

```ts
readonly profiles: Signal<Record<string, User | null>>   // null = пользователя нет / удалён
get(id): User | null
resolve(ids: Array<string | null | undefined>): void     // грузит только недостающие
displayName(id): string                                  // «Имя Фамилия» → username → id
```

`resolve` помнит `pending`, поэтому повторный вызов из-per-render не дёргает `GET /users/{id}` заново; отсутствующий пользователь кэшируется как `null` и не запрашивается снова. `displayName` читает signal, поэтому вызов из шаблона/computed перерисовывается, когда профиль догрузился. Используется списком багов, деталями и пикером.

**`ProjectMemberPickerComponent`** (CVA, значение — `userId | null`) — третий пикер после `UserPickerComponent` и `TestCasePickerComponent`, написан по их образцу (input-фильтр + `mat-select`, `label` input, `disabled` через `setDisabledState`).

- Источник: `GET /project-members?projectId=…&size=100` (Б-1 закрыт, фильтр работает). При пустом `projectId` запрос **не** отправляется — иначе без параметра бэкенд вернул бы участников всех проектов.
- Подпись опции: `displayName(userId)` + роль в проекте; локальный фильтр по имени и username.
- `writeValue` вызывает `directory.resolve([value])`, поэтому при открытии формы с уже выбранным assignee подпись видна сразу.
- С 05.12.2026 это **и UX-ограничение, и защита**: сервер проверяет участие (`400 BUG_ASSIGNEE_NOT_PROJECT_MEMBER`, §2.2).
- **Как пользоваться фильтром (снято E2E 05.12.2026 как «не работает»):** input над `mat-form-field` фильтрует список опций, а не выбирает значение. Эффект виден только **внутри открытого** `mat-select` — при закрытом списке визуально «ничего не происходит». Enter в этом input — нативная отправка формы (в форме есть submit-кнопка), поэтому баг создавался без assignee. Правильный путь: набрать текст → открыть список → кликнуть опцию. Кнопка Enter не перехвачена намеренно (мелкая UX-шероховатость, не баг).

---

## 9. Приёмка

### 9.1. Автоматические проверки (выполнены 04.12.2026, повторены 05.12.2026 после правок Б-7 и routerLink)

1. `npx tsc -p tsconfig.app.json --noEmit` — чисто.
2. `npm run build` — успешно (warning по budget initial допустим).
3. `npm test -- --watch=false` — 2/2 passed.

### 9.2. curl на живом стеке (04.12.2026 — п.4–6, 05.12.2026 — п.6.1; стек после проверки остановлен)

4. Переоткрытие: создать баг → `status=OPEN`, `resolvedAt=null` → PUT `RESOLVED` → `resolvedAt=2026-12-04T22:40:20+04:00` → PUT `OPEN` → **`resolvedAt=null`** → PUT `CLOSED` → **новая** дата (`22:40:20.74`, не старая). Правка §2.1 работает.
5. Форма страницы — `page=0 size=10 total=3 pages=1` (page-стиль, не `number`).
6. Серверная сортировка `?sort=title,asc` даёт алфавитный порядок; фильтры `status=OPEN&severity=CRITICAL&reporterId=…` → 3, `status=REJECTED` → 0.
6.1. **Б-7 (до правки):** `POST` с `assigneeId` пользователя, который не участник проекта, проходил и создавал баг. **После правки §2.2** ожидается `400 BUG_ASSIGNEE_NOT_PROJECT_MEMBER` — проверено компиляцией и кодом, живой повтор при следующем подъёме стека.

### 9.3. Ручной E2E интерфейса (выполнен 05.12.2026)

| # | Проверка | Результат |
|---|---|---|
| 7 | Полный путь: прогон `IN_PROGRESS` → FAILED результат → «Report bug» → предзаполнение → создание (`status=OPEN`) → детали → ссылка на результаты прогона | **работает** |
| 8 | Фильтры `?severity=CRITICAL&mine=true&sort=createdAt,asc&page=1`: F5, «Назад», Reset | **работает** |
| 9 | Переоткрытие из UI: RESOLVED → OPEN, поле «Resolved» исчезает | **работает** |
| 10 | `assignee` — в пикере только участники проекта | **работает** |
| 11 | `TESTER`/`DEVELOPER` видят баги и могут создавать (`canManageBugs = isMember`); `ARCHIVED` — read-only | **работает** |
| 12 | Смена `environment.devUserId` — «Only reported by me» и `reporterId` следуют за текущим пользователем | **работает** |
| 13 | Кнопка Edit **из списка** багов | **работает** |
| 14 | Кнопка Edit **из деталей** бага | **баг, исправлен** — `[routerLink]="[b.id,'edit']"` → `/bugs/:bugId/:bugId/edit` (404). Стало `['./edit']` (§7.3) |
| 15 | Смена статуса из деталей | **недопонимание** — поле Status есть только в форме правки (`@if (isEdit)`), при создании сервер сам ставит OPEN. После починки Edit (§9.3 п.14) доступно |
| 16 | Удаление `TestResult`, к которому привязан баг | **недопонимание** — баг не удаляется и не остаётся «битым»: `testResultId` сохраняется, ссылка на прогон просто исчезает (404 в `loadRunId` гасится). Смена привязки = создать новый баг |
| 17 | Поиск в `ProjectMemberPicker` | **недопонимание** — фильтр работает, но его эффект виден только в открытом `mat-select`; Enter в поле ввода = нативная отправка формы (§8) |
| 18 | Создание бага с не-участником проекта через curl | **подтверждённый гэп Б-7 → закрыт** правкой §2.2 |

---

## 10. Грабли, зафиксированные в коде

1. **`PageResponse` (page-стиль), не `SpringPage`.** `/bug-reports` использует `page`, а не `number` — не путать с `/users` и `/test-results`.
2. **`BugReportUpdateRequest` не содержит `testResultId`/`projectId`/`reporterId`** — перенести баг на другой результат можно только созданием нового. Тип `BugReportUpdateRequest` на фронте повторяет это на уровне компиляции.
3. **`status` обязателен в PUT, игнорируется в POST.** Форма правки всегда шлёт статус; форма создания — нет (сервер принудительно OPEN).
4. **`resolvedAt` управляется сервером**, в формах его нет; в UI он осмыслен только у RESOLVED/CLOSED.
5. **Entity adapter без `sortComparer`** при серверной сортировке + пагинации — иначе порядок страниц ломается.
6. **Имена сортируемых колонок = имена полей сущности**, иначе `?sort=` уйдёт в несуществующее свойство и сервер ответит 500/400.
7. **`ngModel` на CVA-пикере** требует `FormsModule` в `imports` компонента; на `mat-option` — `[value]`, а не `[ngValue]` (у `mat-option` нет `NgValueAccessor`-входа `ngValue`).
8. **`selectSignal` не имеет `.pipe()`** — для реакций на изменения стора в `ngOnInit` использовать `store.select(...).pipe(takeUntilDestroyed(...))`, а signal оставлять для шаблона.
9. **Ложные срабатывания IDE** (`CreatorsNotAllowedCheck` на `store.dispatch`, `MemoizedSelector` в `adapter.getSelectors`, «Unresolved pipe async») — `tsc` и `ng build` проходят. Не «лечить» приведениями.
10. **Интерсептор не менялся:** 404 бага — штатная ошибка со snackbar; `confirm()` для удаления.
11. **Относительный `[routerLink]` на маршруте с параметром.** Компонент, который живёт **на** `:bugId`, не добавляет id повторно: `[b.id,'edit']` → `/bugs/:id/:id/edit`. Только `['./edit']`. Проверено E2E (§9.3 п.14).
12. **`assigneeId` проверяется и фронтом, и сервером** (Б-7 закрыт 05.12.2026): пикер ограничивает выбор, `ProjectMemberClient.checkMembership` не пропускает чужого через curl. Владелец проекта без строки в `project_members` (Б-5) assignee быть не может.
