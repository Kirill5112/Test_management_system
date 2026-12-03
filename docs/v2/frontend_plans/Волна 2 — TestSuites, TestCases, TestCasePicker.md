# План волны 2: TestSuites (дерево) + TestCases + TestCasePicker

> Документ для агента-исполнителя. Требования — `docs/v2/Конспект 6` (§3, §6, §8), фактическое состояние — `Конспект 7` (волна 0) и `Конспект 8` (волна 1). Здесь — что делать, в каком порядке, с какими контрактами и на какие грабли не наступать.
>
> **НЕ согласованы правки бэкенда:** Б-12 (фильтры `/test-suites` не работают), Б-13 (фильтр `/test-cases` не работает), Б-4 (нет фильтра по `projectId`). Все три — блокер или сильное упрощение фронта; см. §1. **Реализация бэкенда без отдельного подтверждения пользователя запрещена** (Конспект 6 §1.5, `koda.md` §6).
> **Согласовано ранее и не переделывать:** волны 0–1, Б-1, реальный `membership`, `UserPicker`.

---

## 0. Цель волны

1. Экран `/projects/:projectId/suites` — **дерево наборов** проекта: создание корневых и вложенных наборов, переименование, изменение родителя, удаление.
2. Кейсы набора: список внутри выбранного узла + полный CRUD (`/cases`, `/cases/new`, `/cases/:caseId`), включая **редактор шагов** (`steps[]` — JSONB на бэкенде).
3. `TestCasePickerComponent` в `shared/pickers/` — заменить UUID-инпут `testCaseId` в диалоге результата (последний оставшийся ручной ввод UUID в MVP).
4. Навигация shell'а получает пункт **Suites**, Overview — ссылку.

Чего в волне 2 **нет**: `BugReports` (волна 3), фильтры/сортировка/URL-состояние списков (волна 3), статистика (волна 4), JWT (волна 5). Права на репозиторий уже есть: `canManageRepository()` + `canWrite()` — новых capability-правил не вводить.

---

## 1. Шаг 0 — бэкенд (три гэпа, каждый требует подтверждения)

### 1.1. Б-12 — `/test-suites` игнорирует фильтры (БЛОКЕР)

`TestSuiteService.list(UUID projectId, UUID parentSuiteId, Pageable)` принимает параметры, но вызывает `suiteRepository.findAll(pageable)`. Дерево показало бы наборы **всех** проектов.

**Repository** (`TestSuiteRepository`, плоская сущность, скалярные UUID — derived-имена работают как для `ProjectMember`, но без `Id`-префикса):

```java
Page<TestSuite> findAllByProjectId(UUID projectId, Pageable pageable);
Page<TestSuite> findAllByProjectIdAndParentSuiteId(UUID projectId, UUID parentSuiteId, Pageable pageable);
Page<TestSuite> findAllByProjectIdAndParentSuiteIdIsNull(UUID projectId, Pageable pageable);
```

**Service** — ветвление (по образцу закрытого Б-1):

```java
Page<TestSuite> page;
if (projectId != null && parentSuiteId != null) {
    page = suiteRepository.findAllByProjectIdAndParentSuiteId(projectId, parentSuiteId, pageable);
} else if (projectId != null) {
    page = suiteRepository.findAllByProjectId(projectId, pageable);
} else {
    page = suiteRepository.findAll(pageable);
}
return PageResponse.of(page.map(suiteMapper::toResponse));
```

Контроллер **не менять**; контракт `PageResponse<TestSuiteResponse>` сохранить. Фронт для дерева использует только `?projectId=` и строит иерархию на клиенте (см. §4.2) — вариант `IsNull` остаётся для будущих lazy-загрузок.

### 1.2. Б-13 — `/test-cases` игнорирует `suiteId` (БЛОКЕР)

`TestCaseService.list(UUID suiteId, Pageable)` → `testCaseRepository.findAll(pageable)`. В `koda.md` этот фильтр считался рабочим — **проверено в коде 02.12.2026: не работает**. Список кейсов набора возвращал бы кейсы всех проектов.

```java
Page<TestCase> findAllBySuiteId(UUID suiteId, Pageable pageable);
```

### 1.3. Б-4 — `/test-cases` без `projectId` (желаательно, снимает N+1)

Нужен для `TestCasePicker` («все кейсы проекта прогона») и для экрана `/cases`. `TestCaseResponse` содержит только `suiteId`, связи `@ManyToOne` в проекте запрещены (`koda.md` §6), поэтому фильтр делается JPQL-join'ом по скалярному полю:

```java
@Query("""
       select tc from TestCase tc
       where tc.suiteId in (select s.id from TestSuite s where s.projectId = :projectId)
       """)
Page<TestCase> findAllByProjectId(UUID projectId, Pageable pageable);
```

В контроллер добавить `@RequestParam(required = false) UUID projectId` и ветвление: `projectId != null` → он; иначе `suiteId != null` → `findAllBySuiteId`; иначе `findAll`.

**Если Б-4 не согласован** — обход на клиенте (§7). Он работает, но даёт 1 + N запросов и полностью загружает кейсы проекта в память; принять осознанно.

### 1.4. Ограничения шага 0

- Только эти три метода + параметр контроллера. Схему, DTO, `ErrorCode`, каскады **не трогать**.
- `mvn -q clean install -pl test-repository-service -am` зелёный; curl-проверка на живом сервере (см. §5.1).

---

## 2. API-контракты (проверено в контроллерах/сервисах 02.12.2026)

Префикс через Gateway: `/api/repository`.

### 2.1. `/test-suites`

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| POST | `/test-suites` | `{projectId*, parentSuiteId?, name*, description?, position?}` | `201` + `TestSuiteResponse`, `Location` |
| GET | `/test-suites?projectId&parentSuiteId&page&size&sort` | — | `PageResponse<TestSuiteResponse>` (page-стиль), по умолчанию `sort=name,asc`, `size=20` |
| GET | `/test-suites/{id}` | — | `TestSuiteResponse` |
| PUT | `/test-suites/{id}` | `{parentSuiteId?, name*, description?, position?}` — **без `projectId`** | `TestSuiteResponse` |
| DELETE | `/test-suites/{id}` | — | `204` |

`TestSuiteResponse` = `{ id, projectId, parentSuiteId, name, description, position, createdAt, updatedAt }`.
Валидация: `projectId @NotNull`, `name @NotBlank @Size(max=255)`.
Ошибки: `PROJECT_NOT_FOUND` (404), `TEST_SUITE_NOT_FOUND` (404), `TEST_SUITE_INVALID_PARENT` (400 — «сам себе родитель», «родитель из другого проекта», «цикл»).

⚠️ `DELETE /test-suites/{id}` — **каскад в БД**: `test_suites.parent_suite_id ... ON DELETE CASCADE` и `test_cases.suite_id ... ON DELETE CASCADE`. Удаление набора удаляет всё поддерево и **все кейсы** поддерева. Сервис никакие проверки перед удалением не делает (`existsByProjectIdAndName` в репозитории не используется).

⚠️ Уникальность `name` в пределах проекта **не проверяется** (метод в репозитории есть, в сервисе не вызван). Два одинаковых имени — нормальный ответ сервера. Не строить UI на предположении уникальности.

### 2.2. `/test-cases`

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| POST | `/test-cases` | `{suiteId*, title*, description?, preconditions?, steps[], expectedResult?, priority*, type*, status?, createdById?}` | `201` + `TestCaseResponse` |
| GET | `/test-cases?suiteId&page&size&sort` | — | `PageResponse<TestCaseResponse>`, по умолчанию `sort=createdAt,desc`, `size=20` |
| GET | `/test-cases/{id}` | — | `TestCaseResponse` |
| PUT | `/test-cases/{id}` | `{title*, description?, preconditions?, steps[], expectedResult?, priority*, type*, status*}` — **без `suiteId`, без `createdById`** | `TestCaseResponse` |
| DELETE | `/test-cases/{id}` | — | `204` |

`TestCaseResponse` = `{ id, suiteId, title, description, preconditions, steps[], expectedResult, priority, type, status, createdById, createdAt, updatedAt }`.

- `TestCaseStep` = `{ order: number | null, action: string, expected: string }` — лежит в **JSONB** (`@JdbcTypeCode(SqlTypes.JSON)`), приходит массивом объектов. Имя ключа — `order` (в JSON не конфликтует с SQL).
- `priority`: `LOW | MEDIUM | HIGH | CRITICAL`; `type`: `MANUAL | AUTOMATED`; `status`: `DRAFT | ACTIVE | DEPRECATED` (при создании не передан → `DRAFT`; при обновлении `status` **обязателен** — `@NotNull`).
- `createdById` опционален, но валидируется (`USER_NOT_FOUND`) → подставлять из `CurrentUserService` (правило Конспекта 6 §5).
- **Перемещение кейса между наборами невозможно**: `suiteId` нет в update. Гэп Б-14 (не согласован) — UI перемещения не делать.

### 2.3. Связь с прогонами (для пикера)

`TestResult` имеет уникальный `(testRunId, testCaseId)` → `TEST_RESULT_ALREADY_EXISTS` (409). `TestResultService.create` проверяет существование кейса (Feign), но **не** принадлежность проекту прогона (Б-6). Пикер ограничивает выбор кейсами проекта — это UX, не защита.

---

## 3. Что уже есть на фронте (не пересоздавать)

```
core/models/page-response.model.ts        PageResponse<T> (page-стиль) — для suites и cases
core/api/http-params.util.ts              toHttpParams
core/auth/current-user.service.ts          userId для createdById
shared/pickers/user-picker/                образец CVA-пикера (писать TestCasePicker по нему)
features/test-results/pages/test-result-form-dialog.component.ts   UUID-инпут testCaseId (заменить)
features/projects/project-shell/           ProjectContextStore (canManageRepository/canWrite), guard'ы
features/projects/projects.routes.ts       children у :projectId — сюда добавить suites/cases
```

Правила (обязательны): standalone + `@if`/`@for`; zoneless (никакого `ChangeDetectorRef`); новые effects — функциональные; NgRx `provideState` в **route-level** `providers`; UUID — `string`; иммутабельные поля (`projectId`, `suiteId`, `createdById`) в update не отправляются; права — только `can*()`; пути только `/api/...`.

Соглашения, проверенные в коде (писать так же, а не изобретать):
- Диалог формы (`test-result-form-dialog.component.ts`) — эталон: `MAT_DIALOG_DATA` через `inject`, `submitting = signal(false)`, в `ngOnInit` подписка на `Actions` + `ofType(createSuccess, updateSuccess)` → `dialogRef.close(true)`, на `*Failure` → `submitting.set(false)`; иммутабельный контрол при правке — `disable()`, значения читать через `getRawValue()`; кнопки `Cancel` / `Save` / `Create` в `mat-dialog-actions align="end"`; стили формы — локальные (`.form { display:flex; flex-direction:column; gap:8px; min-width:420px }`).
- Глобальные классы в `styles.scss`: только `.page-title`, `.page-header`, `.muted`, `code`. Остальное — в `styles` компонента.
- Список (`test-result-list.component.ts`) — эталон: `projectId()` берётся из `ProjectContextStore`, `runId()` — из `ActivatedRoute` (paramsAs? см. текущий код), write-кнопки под `canEdit()` = `canManageRepository() && canWrite()`, `confirm()` перед удалением, после закрытия диалога — перезагрузка страницы списка.
- `ProjectContextStore` уже предоставляет `canManageRepository()` и `canWrite()` — **новых capability-методов для записи в волне 2 не нужно**; для просмотра наборов/кейсов достаточно существующего факта членства (guard + shell), см. §4.5 про имя метода.

---

## 4. Порядок работ

### 4.1. Модели и API-сервисы

**`core/models/test-suite.model.ts`** (новый):

```ts
export interface TestSuite {
  id: string; projectId: string; parentSuiteId: string | null;
  name: string; description: string | null; position: number | null;
  createdAt: string; updatedAt: string;
}
export interface TestSuiteCreateRequest {
  projectId: string; parentSuiteId?: string | null;
  name: string; description?: string | null; position?: number | null;
}
export type TestSuiteCreateInput = Omit<TestSuiteCreateRequest, 'projectId'>;
export interface TestSuiteUpdateRequest {        // projectId нет — иммутабелен
  parentSuiteId?: string | null; name: string;
  description?: string | null; position?: number | null;
}
```

**`core/models/test-case.model.ts`** (новый):

```ts
export type TestCasePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TestCaseType = 'MANUAL' | 'AUTOMATED';
export type TestCaseStatus = 'DRAFT' | 'ACTIVE' | 'DEPRECATED';
export const TEST_CASE_PRIORITIES: TestCasePriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const TEST_CASE_TYPES: TestCaseType[] = ['MANUAL', 'AUTOMATED'];
export const TEST_CASE_STATUSES: TestCaseStatus[] = ['DRAFT', 'ACTIVE', 'DEPRECATED'];

export interface TestCaseStep { order: number | null; action: string; expected: string; }
export interface TestCase {
  id: string; suiteId: string; title: string; description: string | null;
  preconditions: string | null; steps: TestCaseStep[] | null;
  expectedResult: string | null; priority: TestCasePriority; type: TestCaseType;
  status: TestCaseStatus; createdById: string | null;
  createdAt: string; updatedAt: string;
}
export interface TestCaseCreateRequest {
  suiteId: string; title: string; description?: string | null;
  preconditions?: string | null; steps?: TestCaseStep[] | null;
  expectedResult?: string | null; priority: TestCasePriority;
  type: TestCaseType; status?: TestCaseStatus; createdById?: string | null;
}
export type TestCaseCreateInput = Omit<TestCaseCreateRequest, 'suiteId' | 'createdById'>;
export interface TestCaseUpdateRequest {
  title: string; description?: string | null; preconditions?: string | null;
  steps?: TestCaseStep[] | null; expectedResult?: string | null;
  priority: TestCasePriority; type: TestCaseType; status: TestCaseStatus;
}
```

**`core/api/test-suite.service.ts`** (новый): `list({projectId, parentSuiteId, page, size, sort})`, `getById`, `create(projectId, input: TestSuiteCreateInput)` (подставляет `projectId`), `update(id, request)`, `delete(id)`.
**`core/api/test-case.service.ts`** (новый): `list({suiteId, projectId?, page, size, sort})`, `getById`, `create(suiteId, input)` (подставляет `suiteId` + `createdById` из `CurrentUserService`), `update(id, request)`, `delete(id)`.
Оба — `PageResponse` (page-стиль), параметры через `toHttpParams`.

### 4.2. Стор `testSuites` + дерево

```
features/test-suites/
  test-suites.routes.ts        provideState('testSuites') + effects; children: '' (дерево), 'new'?, ':suiteId'
  pages/suite-tree.component.ts
  pages/suite-form-dialog.component.ts
  store/test-suite.{actions,reducer,effects,selectors}.ts
```

- Actions: `loadMany({projectId, size})`, `create({projectId, request})`, `update({id, request})`, `remove({id})` + `*Success/*Failure`.
- Reducer: entity adapter по `TestSuite.id`, `setAll` на `loadManySuccess`.
- Дерево строится **из одного запроса** (`size: 200`) в селекторе: `Map<parentId | 'root', TestSuite[]>`, обход `position ?? 0` → `name.localeCompare`. Никаких N запросов по `parentSuiteId`.
- UI дерева: **`mat-tree` + `FlatTreeControl` + `MatTreeFlattener`** (`@angular/material/tree`, узел = `{suite, level}`; expand/collapse через `expandedMap`, как в примерах Material). Вложенный `mat-nav-list` рекурсивным компонентом — вариант хуже: каждый уровень отдельный компонент, сложнее с выделением узла и виртуализацией. Выбранное решение не смешивать.
- Композиция экрана: слева дерево наборов (выбранный узел — signal `selectedSuiteId`), справа панель кейсов выбранного узла (список `testCases` + кнопки CRUD, форма кейса — отдельный маршрут, не диалог: полей много, включая шаги).
- Диалог набора: `name` (обязателен, ≤255), `description`, `position` (number), **родитель** — `mat-select` по наборам проекта с исключением: сам узел и все его потомки (иначе 400 `TEST_SUITE_INVALID_PARENT`; серверная проверка остаётся источником истины).
- Удаление: подтверждение с явным предупреждением о каскаде — посчитать размер поддерева и суммарное число кейсов в нём (данные уже в сторах, если кейсы загружались; иначе — формулировка «все вложенные наборы и их кейсы безвозвратно удалятся»).
- Все write-кнопки: `canManageRepository() && canWrite()` — две разные проверки, как в `test-run-list`.

### 4.3. Стор `testCases` + экраны кейсов

```
features/test-cases/
  cases.routes.ts              provideState('testCases') + effects; '', 'new', ':caseId'
  pages/case-list.component.ts        (в панели набора + плоский /cases)
  pages/case-form.component.ts        (создание/правка + редактор steps)
  pages/case-detail.component.ts      (просмотр, steps таблицей)
  store/test-case.{actions,reducer,effects,selectors}.ts
```

- Actions: `loadMany({suiteId?, projectId?, page, size, sort})`, `loadOne({id})`, `create({suiteId, request})`, `update({id, request})`, `remove({id})` + успех/фейлур.
- `case-form`: `FormArray` шагов — строки `order` (авто по индексу, 1-based), `action`, `expected`; кнопки add / remove / up / down. `suiteId` при создании берётся из контекста (из панели набора) или из select набора (при входе через `/cases/new`); в **update не отправляется**.
- Валидация клиентски: `title` ≤255 обязателен; `priority`/`type`/`status` (в правке) — required select'ы.
- Колонки списка: `title`, `priority` (chip), `type`, `status` (chip), `actions`.
- Deep link `/cases/:caseId` — `loadOne` + `GET /test-cases/{id}` (работает без Б-4).

### 4.4. `TestCasePickerComponent` + интеграция

`shared/pickers/test-case-picker/test-case-picker.component.ts` — по образцу `UserPickerComponent`: standalone, `ControlValueAccessor`, `input excludedTestCaseIds: string[]`, значение — `caseId | null`, локальный фильтр по `title`, подпись — `title` + набор + `priority`.

Источник данных: `TestCaseService.list({ projectId, size: 200 })` (Б-4) **или** обход без Б-4 (§7). Пометить `// TODO(Б-4)`.

Интеграция в `features/test-results/pages/test-result-form-dialog.component.ts`:
- `TestResultDialogData` расширить: `{ testRunId: string; projectId: string; existingTestCaseIds: string[]; result?: TestResult }`;
- заменить инпут `testCaseId` (строки 39–45 текущего файла) на `<app-test-case-picker formControlName="testCaseId" [excludedTestCaseIds]="data.existingTestCaseIds" />` — контрол остаётся `string | null`, CVA-пикер подставляется в `formControlName` без обёрток;
- при правке — как сейчас: `this.form.controls.testCaseId.disable()` и чтение через `getRawValue()`;
- закрытие диалога не менять (подписка на `Actions`/`ofType` в `ngOnInit`).

В `features/test-results/pages/test-result-list.component.ts` (`addResult`, `edit` → `openDialog`): передать `projectId: this.projectId()` (уже доступен из `ProjectContextStore`) и `existingTestCaseIds` из загруженной страницы результатов (`selectAllTestResults` → `map(r => r.testCaseId)`).

⚠️ `existingTestCaseIds` покрывает только текущую страницу списка (обычно 10–20 из `size`). Это UX-подсказка, а не защита: полный контроль — `TEST_RESULT_ALREADY_EXISTS` (409) на сервере, интерсептор его покажет. Можно увеличить `size` запроса результатов до 200 при открытии диалога — но не усложнять без необходимости.

### 4.5. Навигация

- `features/projects/projects.routes.ts`: в `children` у `:projectId` (сейчас порядок `overview, settings, members, runs`) добавить `suites` и `cases` **между `members` и `runs`** — смысловой порядок `overview, settings, members, suites, cases, runs`. Оба под `canActivate: [projectMembersGuard]`-образным guard'ом просмотра: **добавить в `project-context.guard.ts` `projectViewGuard`** (условие — `ctx.canViewProject()`, он уже существует как computed) и перевести на него `members` тоже — `projectMembersGuard` при этом оставить или переименовать одним движением, чтобы guard'ы назывались по праву, а не по сущности.
- `features/projects/project-shell/project-shell.component.ts`: в классе capabilities пробрасываются прямыми ссылками (`readonly canViewMembers = this.context.canViewMembers;`). Добавить `readonly canViewProject = this.context.canViewProject;` и в шаблоне — пункт **Suites** (иконка `account_tree`) **после `Runs`, до блока `Members`**:

```html
@if (canViewProject()) {
  <a mat-button routerLink="suites" routerLinkActive="active">
    <mat-icon>account_tree</mat-icon>
    Suites
  </a>
}
```

Отдельный пункт Cases в шапку не добавлять (вход в кейсы — через Suites и Overview), чтобы навигация не разрасталась.
- `features/projects/pages/project-overview.component.ts`: в существующий блок быстрых ссылок (Runs/Members) добавить Suites.

---

## 5. Критерии готовности (приёмка)

### 5.1. Бэкенд (если шаг 0 согласован)

1. `curl ".../api/repository/test-suites?projectId=<A>&size=100"` — только наборы A; `parentSuiteId=<suite>` — только дети.
2. `curl ".../api/repository/test-cases?suiteId=<s>&size=100"` — только кейсы `s`; с `projectId=<A>` — все кейсы A (если Б-4).

### 5.2. Фронт

3. Дерево: создание корневого и дочернего набора, раскрытие/сворачивание, deep link `/projects/<A>/suites` после F5 восстанавливает контекст.
4. Смена родителя: вариант «сам себя» и «свой потомок» **не предлагается** в select; при обходе через API — 400 обрабатывается по `code` без падения UI.
5. Удаление набора: подтверждение с предупреждением о каскаде; после удаления дерево перечитывается.
6. Кейсы: создание с 3+ шагами (порядок сохраняется после перезагрузки страницы), правка, удаление; `title` и обязательные selects валидируются клиентски; в PUT нет `suiteId`/`createdById`.
7. `/projects/<A>/cases/new` создаёт кейс в выбранном наборе; `/cases/:caseId` открывается deep link.
8. Форма результата: вместо UUID-инпута — пикер, ограниченный кейсами проекта; уже выставленные в прогоне кейсы недоступны; попытка создать дубль не проходит из UI.
9. `TESTER`/`DEVELOPER` и `ARCHIVED`-проект: write-кнопки скрыты (`canManageRepository()` / `canWrite()`), чтение доступно.
10. `npx tsc -p tsconfig.app.json --noEmit` — чисто; `npm run build` — успешно (warning budget допустим); `npm test -- --watch=false` — зелёные.

---

## 6. Файлы: создать / изменить

**Создать**
```
core/models/test-suite.model.ts
core/models/test-case.model.ts
core/api/test-suite.service.ts
core/api/test-case.service.ts
shared/pickers/test-case-picker/test-case-picker.component.ts
features/test-suites/test-suites.routes.ts
features/test-suites/pages/suite-tree.component.ts
features/test-suites/pages/suite-form-dialog.component.ts
features/test-suites/store/test-suite.{actions,reducer,effects,selectors}.ts
features/test-cases/cases.routes.ts
features/test-cases/pages/case-list.component.ts
features/test-cases/pages/case-form.component.ts
features/test-cases/pages/case-detail.component.ts
features/test-cases/store/test-case.{actions,reducer,effects,selectors}.ts
```

**Изменить**
```
features/projects/projects.routes.ts                         (+ suites, cases)
features/projects/project-shell/project-shell.component.ts   (+ пункт Suites)
features/projects/pages/project-overview.component.ts        (+ ссылки Suites / All cases)
features/test-results/pages/test-result-form-dialog.component.ts   (UUID-инпут → TestCasePicker)
features/test-results/pages/test-result-list.component.ts    (+ projectId, существующие testCaseId в data диалога)
koda.md                                                      (§5 состояние, §10 гэпы Б-12/Б-13/Б-14, §9 волна 2)
docs/v2/Конспект 9 (новый) ...                               (после приёмки)
```

**Бэкенд — только после подтверждения (§1)**
```
test-repository-service/.../repository/TestSuiteRepository.java    (+ 2–3 derived-метода)   Б-12
test-repository-service/.../service/TestSuiteService.java          (фильтрация в list)      Б-12
test-repository-service/.../repository/TestCaseRepository.java     (+ findAllBySuiteId[, +projectId]) Б-13/Б-4
test-repository-service/.../service/TestCaseService.java           (фильтрация в list)      Б-13/Б-4
test-repository-service/.../controller/TestCaseController.java     (+ @RequestParam projectId) Б-4
```

---

## 7. Временные обходы несогласованных гэпов (помечать TODO)

| Гэп | Если не согласован — обход | После согласования |
|---|---|---|
| Б-12 (suites без фильтра) | **обхода нет** — дерево по всем наборам проекта невозможно. Волна 2 не стартует | derived-запросы |
| Б-13 (cases без фильтра) | Только `/cases/:caseId` по id; список кейсов набора — через Б-4-обход ниже | `findAllBySuiteId` |
| Б-4 (cases без projectId) | `suites?projectId=A&size=200` → `forkJoin` по `test-cases?suiteId=...&size=200`; результаты в один стор/кэш, повтор не дёргать | `?projectId=` одним запросом |
| Б-14 (нет перемещения кейса) | Перемещение не предлагать; подсказка «создать копию в другом наборе» | `suiteId` в update |
| Б-6 (чужой кейс в результате) | Пикер ограничен кейсами проекта (UX-защита) | серверная проверка |

---

## 8. Грабли

1. **`steps[].order`** — поле `order` зарезервировано в SQL, но `steps` лежит в JSONB, поэтому безопасно. На фронте всегда проставлять `order = index + 1` при отправке; на сервере порядок **не** сортируется — выводить как пришло.
2. **`steps: null` vs `[]`** — бэкенд принимает `null` и может вернуть `null`; в редакторе нормализовать через `?? []`.
3. **`status` обязателен в PUT** (`@NotNull`), но опционален в POST. Форма правки всегда шлёт статус.
4. **Каскадное удаление наборов** (§2.1) — самое опасное действие волны; подтверждение обязательно, текст — про всё поддерево и кейсы.
5. **Уникальности имени набора нет** — не использовать `name` как ключ, только `id`.
6. **`position` может быть `null`** — сортировка `position ?? 0`, затем по `name`.
7. **Два `provideState` на ветке.** `testSuites` нужен и внутри экрана кейсов (select набора) — объявлять сторы на общем родителе (`suites`-маршрут), а не дублировать на `cases`, иначе при переходе состояние пересоздастся.
8. **`PageResponse` vs `SpringPage`.** Suites/cases — page-стиль (`page.page`). Не путать с `users` (number-стиль).
9. **`sort` для дерева.** По умолчанию бэкенд сортирует по `name` в пределах всей страницы — при `size: 200` порядок внутри уровня доводится на клиенте; серверную сортировку по `position` не заказывать без согласования.
10. **`size` по умолчанию 20** — в дереве и пикере явно указывать `size: 200` с комментарием «до пагинации дерева/Б-4».
11. **`createdById`** подставляет `core/api/test-case.service.ts`, в форме поля нет (`Omit<>`-тип защищает на уровне типов).
12. **`CreatorsNotAllowedCheck`** в IDE на `store.dispatch` — ложные, `tsc` проходит. Не «лечить» приведениями.
13. **Zoneless** — никаких подписок без `takeUntilDestroyed`; асинхронные данные только через signals/`async pipe`.
14. **Интерсептор** новых исключений не требует: 404 набора/кейса — штатная ошибка со snackbar (в отличие от membership).

---

## 9. Чек-лист исполнителя

- [ ] §1: получить решение по Б-12/Б-13/Б-4 (без Б-12 и Б-13 волну не начинать).
- [ ] Шаг 0: репозиторий + сервис (+ контроллер для Б-4), `mvn clean install`, curl по §5.1.
- [ ] Модели `test-suite` / `test-case` + два API-сервиса (`Omit`-инпуты, `createdById` в сервисе).
- [ ] Стор `testSuites` (функциональные effects) + дерево + диалог набора (select родителя без себя/потомков, каскадное подтверждение).
- [ ] Стор `testCases` + список + форма с редактором шагов (`FormArray`) + detail.
- [ ] `TestCasePicker` (CVA, `excludedTestCaseIds`, контекст проекта).
- [ ] Замена UUID-инпута в `test-result-form-dialog`, передача `projectId` + существующих `testCaseId` из списка результатов.
- [ ] Маршруты `suites`/`cases` в `projects.routes.ts`, пункт Suites в shell, ссылки в Overview.
- [ ] `tsc --noEmit`, `npm run build`, `npm test -- --watch=false`.
- [ ] Ручной E2E по §5.2 (включая смену пользователя через `environment.devUserId` для проверки `TESTER`).
- [ ] Обновить `koda.md` и написать `Конспект 9` (фактическая структура + отклонения от этого плана).
