# Конспект 11 (новый): Frontend — волна 4 реализована, статистика прогона, UX-полировка, budget

> Фиксирует **фактическое состояние фронта и бэкенда** после волны 4. Требования — Конспект 6, состояние после волн 0/1/2/3 — Конспекты 7/8/9/10.
>
> **Статус на 06.12.2026:** код реализован, `npx tsc -p tsconfig.app.json --noEmit` / `npm run build` / `npm test -- --watch=false` зелёные, сборка **без warning по budget**. Ручной E2E — по чек-листу §11.2 (выполняется пользователем на живом стеке).

---

## 1. Резюме: цель волны → статус → где в коде

| Цель волны 4 | Статус | Где |
|---|---|---|
| Бэкенд: серверная статистика прогона (Б-15) | **реализован**, сборка `mvn -o clean install -pl tms-common,test-execution-service -am -DskipTests` зелёная | `RunSummaryResponse`, `TestResultService.summary`, `TestResultController#summary` |
| Карточка Summary на экране прогона и на экране результатов | **реализована** | `shared/run-summary/`, `test-run-detail.component.ts`, `test-result-list.component.ts` |
| Мини-статистика проекта в Overview | **реализована** | `project-overview.component.ts` |
| Подтверждения вместо `confirm()` | **реализованы**, 9 вызовов заменены | `shared/confirm/` |
| Empty state на всех списках | **реализован**, 9 экранов | `shared/empty-state/` |
| Скелетоны вместо спиннеров | **реализованы**, 10 экранов | `shared/skeleton/`, `styles.scss` |
| Человекочитаемые имена вместо UUID | **реализованы** | `TestCaseDirectoryService`, `UserDirectoryService` |
| Единый вид статус-чипов | **реализован**, 6 экранов | `styles.scss` + `shared/status-chip/chip.util.ts` |
| Snackbar об успешных мутациях | **реализован** в runs / results / bugs | `shared/notify/` + effects |
| Заголовки вкладок | **реализованы** | `core/title/tms-title.strategy.ts` + `title` у маршрутов |
| Budget initial | **поднят** до 800 kB / 1.2 MB | `angular.json` |

Чего в волне 4 **нет**: авторизация/JWT (волна 5), статистика по нескольким прогонам/проекту, экспорт отчётов.

---

## 2. Бэкенд: Б-15 — серверная статистика прогона

До волны 4 статистику можно было посчитать только на клиенте, выкачав все результаты прогона (а их число не ограничено `size`). Поэтому агрегация сделана на сервере.

### 2.1. DTO `tms-common/.../dto/RunSummaryResponse.java`

```java
public record RunSummaryResponse(
        long total,
        long passed,
        long failed,
        long blocked,
        long skipped
) {}
```

`total` включает все четыре статуса: `total = passed + failed + blocked + skipped`. Отличается от `TestRunFinishedEvent.Summary` (там `skipped` нет — событие фиксирует итог для `audit_log`, а UI показывает распределение).

### 2.2. `TestResultService.summary(UUID testRunId)`

```java
@Transactional(readOnly = true)
public RunSummaryResponse summary(UUID testRunId) {
    if (!testRunRepository.existsById(testRunId)) {
        throw new ResourceNotFoundException(ErrorCode.TEST_RUN_NOT_FOUND, "TestRun not found: " + testRunId);
    }
    return new RunSummaryResponse(
            testResultRepository.countByTestRunId(testRunId),
            testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.PASSED),
            testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.FAILED),
            testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.BLOCKED),
            testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.SKIPPED));
}
```

Пять `COUNT`-запросов по индексу `test_run_id` — стоимость не зависит от числа результатов. Новых методов в репозитории не потребовалось: `countByTestRunId` и `countByTestRunIdAndStatus` уже были.

### 2.3. `TestResultController`

```java
@GetMapping("/summary")
public RunSummaryResponse summary(@RequestParam UUID testRunId) { ... }
```

Метод объявлен **до** `@GetMapping("/{id}")`, чтобы `/summary` не перехватывался как UUID-параметр. Через Gateway: `GET /api/execution/test-results/summary?testRunId=<uuid>`.

---

## 3. Прирост структуры фронта

```
tms-frontend/src/app/
  core/
    api/
      run-summary.service.ts          новый: GET /execution/test-results/summary?testRunId=
      test-case-directory.service.ts  новый: кэш TestCase по id (title вместо UUID)
    models/
      run-summary.model.ts            новый: RunSummary + EMPTY_RUN_SUMMARY
    title/
      tms-title.strategy.ts           новый: TitleStrategy → «TMS · <title>»
  shared/
    run-summary/run-summary.component.ts        новый: карточка Summary
    confirm/{confirm-dialog,confirm.service}.ts  новый: MatDialog-подтверждение
    empty-state/empty-state.component.ts        новый: icon + title + hint + ng-content
    skeleton/list-skeleton.component.ts          новый: shimmer-скелетон
    notify/notification.service.ts              новый: обёртка над MatSnackBar
    status-chip/chip.util.ts                    новый: chipClass(status)
```

Изменённые файлы: `styles.scss` (чипы + shimmer), `app.config.ts` (`TitleStrategy`), все `*.routes.ts` (`title`), `test-run.effects.ts` (класс → функциональные + snackbar), `test-result.effects.ts` / `bug-report.effects.ts` (snackbar), 10 экранов списков/деталей (скелетоны, empty state, чипы, имена), `project-overview.component.ts` (счётчики + owner), `bug-form.component.ts` (название кейса в плашке), `angular.json` (budget).

---

## 4. Контракт статистики

`GET /api/execution/test-results/summary?testRunId=<uuid>` → `RunSummary`

```json
{ "total": 12, "passed": 7, "failed": 3, "blocked": 1, "skipped": 1 }
```

`404 TEST_RUN_NOT_FOUND` — прогона нет. Отдельного `ErrorCode` под статистику не нужно.

`RunSummaryService.load(testRunId)` — единственная точка вызова; ошибку гасит вызывающий компонент (`EMPTY_RUN_SUMMARY`), snackbar показывает интерсептор.

---

## 5. Статистика на экранах

### 5.1. `RunSummaryComponent` (presentational)

`input.required<RunSummary>()`. Внутри: полоса распределения (4 сегмента по долям), строка «Passed X of Y (Z %)» и четыре чипа (`Passed/Failed/Blocked/Skipped`). При `total = 0` полосы нет, вместо неё «No results yet». `shareOf()` / `passRate()` — методы класса (в шаблоне доступны только так; импортированные функции в шаблон Angular не попадают).

### 5.2. Где показывается и когда перезагружается

| Экран | Загрузка | Перезагрузка |
|---|---|---|
| `test-run-detail.component.ts` | `paramMap` → `loadSummary(runId)` | подписка на `startSuccess` / `completeSuccess` / `abortSuccess` |
| `test-result-list.component.ts` | вместе с первой страницей результатов | после диалога create/edit (если `changed`) и после `deleteSuccess` |

`projectId` в запросе статистики не участвует — прогон уже однозначен по `runId`.

### 5.3. Overview: счётчики проекта

`project-overview.component.ts` делает 4 лёгких запроса `size: 1` и берёт только `totalElements`:

| Счётчик | Запрос |
|---|---|
| Test runs | `GET /test-runs?projectId=&page=0&size=1` |
| Open bugs | `GET /bug-reports?projectId=&status=OPEN&page=0&size=1` |
| Test suites | `GET /test-suites?projectId=&page=0&size=1` |
| Test cases | `GET /test-cases?projectId=&page=0&size=1` |

Ошибка запроса → `null` → в UI «—» (счётчик не блокирует страницу). Быстрые ссылки (`Runs/Bugs/Suites/Cases/Members/Settings`) остались как были.

---

## 6. UX-полировка

### 6.1. Подтверждения

`ConfirmService.confirm({title, message, confirmLabel?, danger?}) → Observable<boolean>` открывает `ConfirmDialogComponent` (`MatDialog`, `afterClosed().pipe(first())`). Заменены 9 нативных `confirm()`:

`bug-detail`, `project-settings`, `project-members`, `case-detail`, `case-list`, `test-result-list`, `test-run-list`, `suite-tree` (сохранён текст про каскад поддерева), `users-list` (деактивация). `danger: true` красит кнопку в `warn`.

### 6.2. Empty state

`EmptyStateComponent` — `icon` (Material), `title`, `hint` + `<ng-content>` для кнопки действия. Применён в: `project-list`, `test-run-list`, `test-result-list`, `bug-list`, `case-list`, `suite-tree`, `users-list`, `project-members`, `case-detail` («No steps»). В `bug-list` — два разных текста: «нет багов вообще» и «ничего не совпало с фильтрами».

### 6.3. Скелетоны

В `styles.scss` — `.skeleton-line`, `.skeleton-block` и keyframes `tms-shimmer` (с `prefers-reduced-motion`). `ListSkeletonComponent`: `rows` (по умолчанию 6) или `block` для экранов деталей. Заменили `mat-progress-spinner` в: projects, runs, run detail, results, bugs, bug detail, cases, case detail, suites, members, users.

### 6.4. Имена вместо UUID

- `TestCaseDirectoryService` — кэш `GET /test-cases/{id}`, `resolve(ids)`, `title(id)`. Используется в колонке «Test case» таблицы результатов и в плашке «Created from a failed test result» формы бага (теперь там ещё и название кейса).
- `UserDirectoryService` (из волны 3) — теперь ещё и `Created by` в деталях прогона, `Executed by` в результатах, `Owner` в Overview, `Created by` в деталях кейса.
- Резолв запускается `effect()`-ом на сигнал загруженных строк/сущности, поэтому новые страницы догружают профили сами.

### 6.5. Статус-чипы

`chipClass(value)` (`IN_PROGRESS` → `chip-in-progress`) + классы в `styles.scss`: `.chip` (база) и модификаторы `passed/active/completed/resolved`, `failed/blocker/critical`, `blocked/open`, `in-progress/created`, `skipped/closed/rejected/archived/inactive/aborted`, `high/medium/low`. Заменены `mat-chip [highlighted]` в `test-run-list`, `test-run-detail`, `test-result-list`, `bug-list`, `bug-detail`, `case-list`. Статус проекта, роль участника и `active` пользователя остались на `mat-chip` — план ограничил шесть экранов.

---

## 7. Snackbar и унификация effects

`NotificationService.success(message)` → `MatSnackBar.open(message, 'OK', {duration: 3000})`. Ошибки по-прежнему показывает интерсептор.

Неперехватывающий effect (`{functional: true, dispatch: false}`) на success-actions:

| Фича | Сообщения |
|---|---|
| test-runs | created / updated / deleted / started / completed / aborted |
| test-results | saved / updated / deleted |
| bug-reports | reported / updated / deleted |

`test-suites`, `test-cases`, `projects` — без snackbar (решение пользователя: только критичные фичи).

Заодно `test-run.effects.ts` переведён с класса `@Injectable()` на функциональные эффекты, как в остальных фичах: `testRunEffects` — объект, `provideEffects(testRunEffects)` в `test-runs.routes.ts`. Все эффекты фронта теперь однородны.

---

## 8. Заголовки вкладок

`TmsTitleStrategy extends TitleStrategy` (root, зарегистрирована в `app.config.ts`): `buildTitle(snapshot)` + префикс → `TMS · <title>`. Маршруты объявляют только короткий `title`:

`Projects`, `New project`, `Overview`, `Settings`, `Members`, `Test suites`, `Test cases`, `New/Edit test case`, `Test case`, `Test runs`, `New/Edit test run`, `Test run`, `Test results`, `Bugs`, `New/Edit bug`, `Bug`, `Users`, `New/Edit user`, `Forbidden`, `Not found`.

---

## 9. Budget

Замер до правки: `Initial total 753.83 kB` (raw), `162.97 kB` (transfer). Лимиты в `angular.json` (`production`):

| | Было | Стало |
|---|---|---|
| `initial.maximumWarning` | 500 kB | **800 kB** |
| `initial.maximumError` | 1 MB | **1.2 MB** |
| `anyComponentStyle` | 4 kB / 8 kB | без изменений |

Тема (`indigo-pink`) не менялась, ленивые чанки не дробились — выбран вариант «поднять лимит над фактом». `npm run build` проходит **без предупреждений**.

---

## 10. Отклонения от первоначального плана

1. **Fallback-подсчёт статистики на клиенте не понадобился.** План предусматривал `summarizeTestResults()` (клиентский пересчёт страницы `size=200` + флаг `partial`). Поскольку Б-15 закрыт в этой же волне, в `RunSummary` нет `passRate`, а `shareOf()`/`passRate()` стали методами компонента; `partial`-режим отсутствует — карточка либо показывает серверные данные, либо `EMPTY_RUN_SUMMARY` при ошибке.
2. **Snackbar — только в трёх фичах** (runs / results / bugs), как договорились; suites/cases/projects не тронуты.
3. **Статус-чипы — только шесть экранов** из плана; `project-list`, `project-shell`, `project-members`, `users-list`, `case-detail` продолжают использовать `mat-chip`.
4. **`MatChipsModule` остался в `imports`** части экранов, где `mat-chip` больше не встречается (модуль уже в ленивом чанке фичи, удаление ничего не даёт по бюджету и только шумит диффом).
5. **`title` — строкой, без резолверов.** Динамические заголовки («Test run: Smoke 1.2») не делались: статический `Test run` достаточно, а резолвер потребовал бы отдельного запроса до навигации.

---

## 11. Приёмка

### 11.1. Автоматические проверки (06.12.2026)

1. `npx tsc -p tsconfig.app.json --noEmit` — чисто.
2. `npm run build` — успешно, **без warning по budget** (`Initial total 753.83 kB`).
3. `npm test -- --watch=false` — 2/2 passed.
4. Бэкенд: `mvn -q -o clean install -pl tms-common,test-execution-service -am -DskipTests` — BUILD SUCCESS.

### 11.2. Ручной E2E (чек-лист, выполняется на живом стеке)

| # | Проверка | Ожидание |
|---|---|---|
| 1 | Прогон без результатов → карточка Summary на деталях и на результатах | «No results yet», полосы нет |
| 2 | Добавить PASSED/FAILED/BLOCKED/SKIPPED → Summary обновляется | счётчики и полоса совпадают с таблицей |
| 3 | `complete` прогона → Summary перечитывается, значения не «залипают» | цифры те же, статус COMPLETED |
| 4 | Overview проекта | 4 счётчика = реальным количествам; при недоступном сервисе — «—» |
| 5 | Удаление/правка результата | Summary и таблица обновляются вместе |
| 6 | Все списки при пустой БД / пустом фильтре | empty state с иконкой и кнопкой; в багах — разные тексты |
| 7 | Удаление набора с поддеревом, деактивация пользователя, удаление бага/результата/прогона/кейса | диалог подтверждения (не `window.confirm`) |
| 8 | Медленная сеть (DevTools throttling) | shimmer-скелетоны вместо спиннеров |
| 9 | Колонки «Test case», «Executed by», «Created by», «Owner» | имена/названия, а не UUID |
| 10 | Заголовки вкладок | `TMS · Projects`, `TMS · Test run`, `TMS · Bugs` … |
| 11 | Создание/правка/удаление прогона, результата, бага | snackbar с текстом действия |
| 12 | `ARCHIVED` проект | read-only баннеры, мутаций нет |
| 13 | Открыть `/runs`, `/suites`, `/cases`, `/members`, `/settings`, `/administration/users` | **баг, исправлен 06.12.2026** — пустой экран на всех, кроме `overview` и `bugs`: `ConfirmService` без `@Injectable` (§12 п.9) |
E2E успешно пройден!!!
---

## 12. Грабли волны

1. **`/summary` объявлять до `/{id}`** — иначе Spring попытается разобрать `summary` как UUID.
2. **Импортированную функцию нельзя вызвать из шаблона** — `chipClass` обязан быть полем компонента (`readonly chipClass = chipClass`), `imports` принимает только компоненты/директивы/пайпы.
3. **`<div />` в шаблоне Angular невалиден** (`NG5002`): самозакрытие допустимо только для void/кастомных элементов. В `ListSkeletonComponent` — явные `<div></div>`.
4. **`@for` требует итерируемого значения** — `rows()` (число) не итерируется, поэтому в компоненте `slots = computed(() => Array.from({length: rows()}))`.
5. **`effect()` должен создаваться в injection context** — поля класса, объявленные после зависимостей (`store`, сервисов); иначе `NG0203`.
6. **`TitleStrategy.buildTitle` принимает `RouterStateSnapshot`** (`getResolvedTitleForRoute` — уже `ActivatedRouteSnapshot`); используем `buildTitle(snapshot)`.
7. **Порядок полей класса важен** для `readonly chipClass = chipClass` и `effect`, ссылающихся на `inject(...)`-поля выше.
8. **Ложные срабатывания IDE** (`CreatorsNotAllowedCheck` на `store.dispatch`, `ConditionallyDisallowActionCreator` на функциональных effects, «Unresolved variable») — `tsc` и `ng build` проходят. Не «лечить» приведениями типов.
9. **Сервис без `@Injectable` — ошибка только в рантайме.** `ConfirmService` был объявлен как обычный класс (`export class ConfirmService` с `inject(MatDialog)`), `tsc` и `ng build` такое пропускают, а `inject(ConfirmService)` в компоненте падает `NullInjectorError` при первом рендере: экран пустой, и роутер остаётся в сломанном состоянии (следующие переходы тоже пустые, пока не откроешь работающий маршрут). Диагностика — по корреляции: падали ровно те экраны, что инжектят `ConfirmService` (`runs`, `suites`, `cases`, `members`, `settings`, `users`), а `overview` и `bug-list` (без него) работали. Лечение: `@Injectable({ providedIn: 'root' })`. Правило: **каждый `inject`-able класс в `shared/`/`core/` обязан иметь `@Injectable`** — проверять при создании, сборка это не поймает.
