# План волны 1: Users (Administration) + ProjectMembers + UserPicker

> Документ для агента-исполнителя. Требования — `docs/v2/Конспект 6`, фактическое состояние фронта — `docs/v2/Конспект 7`. Здесь — что делать, в каком порядке, с какими контрактами и на какие грабли не наступать.
>
> **Согласовано пользователем:** гэп **Б-1** (фильтрация `GET /project-members`) — можно править бэкенд.
> **НЕ согласованы:** Б-2 (`/users` без поиска), Б-3 (нет username/email в `ProjectMemberResponse`), Б-9 (`/users` — сырой `Page`). Волна 1 обязана работать **без** них, с временными обходами (см. §7). Не начинать правки Б-2/Б-3 без отдельного подтверждения.

---

## 0. Цель волны

1. Экран `Administration → Users`: полный CRUD (создание, правка, деактивация, смена пароля) + пункт меню включён.
2. Экран `/projects/:projectId/members`: список участников проекта, добавление через `UserPicker`, смена роли, удаление.
3. `UserPickerComponent` в `shared/pickers/` — переиспользуемый (в волне 3 пойдёт на `assignee` бага).
4. Замена заглушки `myMembership` в `ProjectContextStore` на реальный запрос — capabilities начинают работать по-настоящему.

Чего в волне 1 **нет**: Suites/Cases (волна 2), Bugs (волна 3), JWT (волна 5). UUID-поля `ownerId`/`createdById`/`executedById` уже удалены в волне 0 — повторно не делать.

---

## 1. Шаг 0 — бэкенд Б-1 (единственная разрешённая правка)

**Файл:** `test-repository-service/src/main/java/org/learn/testRepositoryService/service/ProjectMemberService.java`

Сейчас `list(...)` игнорирует параметры:

```java
Page<ProjectMemberResponse> page = memberRepository.findAll(pageable).map(memberMapper::toResponse);
```

**Файл:** `.../repository/ProjectMemberRepository.java` — добавить derived-запросы по `@EmbeddedId`:

```java
Page<ProjectMember> findAllByIdProjectId(UUID projectId, Pageable pageable);
Page<ProjectMember> findAllByIdUserId(UUID userId, Pageable pageable);
Page<ProjectMember> findAllByIdProjectIdAndIdUserId(UUID projectId, UUID userId, Pageable pageable);
```

**Сервис:**

```java
Page<ProjectMember> page;
if (projectId != null && userId != null) {
    page = memberRepository.findAllByIdProjectIdAndIdUserId(projectId, userId, pageable);
} else if (projectId != null) {
    page = memberRepository.findAllByIdProjectId(projectId, pageable);
} else if (userId != null) {
    page = memberRepository.findAllByIdUserId(userId, pageable);
} else {
    page = memberRepository.findAll(pageable);
}
return PageResponse.of(page.map(memberMapper::toResponse));
```

Ограничения:
- Контроллер **не менять** (`ProjectMemberController` уже принимает `projectId`/`userId`).
- Контракт ответа не менять: `PageResponse<ProjectMemberResponse>` (`{content, page, size, totalElements, totalPages}`).
- Сортировка по умолчанию в контроллере — `id.projectId ASC`. При фильтре по одному проекту это константа → добавить в контроллере/сервисе сортировку по `id.userId` для `projectId != null` **или** оставить (не критично, отметить в PR). Не ломать `@PageableDefault`.
- Проверка: `curl "http://localhost:8080/api/repository/project-members?projectId=<uuid>&size=50"` возвращает только участников этого проекта; `&userId=<uuid>` — только его членства; оба — одна запись или пусто.
- `mvn -q clean install` должен быть зелёным.

---

## 2. API-контракты (проверено в коде; через Gateway — префикс `/api/repository`)

### 2.1. `/project-members`

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| POST | `/project-members` | `{projectId, userId, roleInProject}` — все `@NotNull` | `201` + `ProjectMemberResponse`, `Location` |
| GET | `/project-members?projectId&userId&page&size&sort` | — | `PageResponse<ProjectMemberResponse>` (page-стиль) |
| GET | `/project-members/{projectId}/{userId}` | — | `ProjectMemberResponse` |
| PUT | `/project-members/{projectId}/{userId}` | `{roleInProject}` | `ProjectMemberResponse` |
| DELETE | `/project-members/{projectId}/{userId}` | — | `204` |

`ProjectMemberResponse` = `{ projectId: UUID, userId: UUID, roleInProject: 'MANAGER'|'TESTER'|'DEVELOPER' }` — **без `id`**, ключ составной, **без username/email** (Б-3).

Ошибки (по `code`): `PROJECT_NOT_FOUND`, `USER_NOT_FOUND`, `PROJECT_MEMBER_ALREADY_EXISTS` (409), `PROJECT_MEMBER_NOT_FOUND` (404).
Если `roleInProject` не передан при создании — сервис ставит `TESTER`; фронт всегда передаёт явно.

### 2.2. `/users`

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| POST | `/users` | `{username, email, password, firstName, lastName, role, active}` | `201` + `UserResponse` |
| GET | `/users?page&size&sort` | — | **сырой `SpringPage<UserResponse>`** (number-стиль), без фильтров (Б-2, Б-9) |
| GET | `/users/{id}` | — | `UserResponse` |
| GET | `/users/by-username/{username}` | — | `UserResponse` |
| PUT | `/users/{id}` | `{username, email, firstName, lastName, role, active}` — **без пароля** | `UserResponse` |
| PATCH | `/users/{id}/password` | `{password}` | `204` |
| DELETE | `/users/{id}` | — | `204` — это **деактивация** (`active=false`), не удаление |

`UserResponse` = `{ id, username, email, firstName, lastName, role, active, createdAt, updatedAt }` (`passwordHash` не отдаётся).

Валидация `UserCreateRequest`: `username` 3–50, `^[a-zA-Z0-9_.-]+$`; `email` `@Email` max 255; `password` 8–100; `firstName`/`lastName` max 100; `role` обязателен; `active` по умолчанию `true`.
Валидация `UserUpdateRequest`: те же поля, кроме пароля; `active` обязателен.
Ошибки: `USERNAME_ALREADY_EXISTS`, `EMAIL_ALREADY_EXISTS` (409), `USER_NOT_FOUND` (404).

`UserRole` = `'ADMIN'|'MANAGER'|'TESTER'|'DEVELOPER'`. `ADMIN` в MVP-логике прав не участвует.

---

## 3. Что уже есть на фронте (не пересоздавать)

```
core/models/user.model.ts            UserRole, User
core/models/project-member.model.ts  ProjectRole, ProjectMember
core/models/page.model.ts            SpringPage<T>   (number-стиль) — для /users
core/models/page-response.model.ts   PageResponse<T> (page-стиль)   — для /project-members
core/auth/current-user.service.ts    userId (signal), devUserId
core/api/http-params.util.ts         toHttpParams(obj)
features/projects/project-shell/project-context.store.ts   capabilities (заглушка membership)
features/projects/project-shell/project-context.guard.ts   projectContextGuard, projectEditGuard
core/interceptors/error.interceptor.ts   403 → /forbidden; 404 проекта → guard; иначе snackbar
```

Правила проекта, обязательные к соблюдению:
- Standalone components, `@if`/`@for`, Material default, никакого `zone.js`.
- NgRx: `createActionGroup` + entity adapter + `provideState`/`provideEffects` в **route-level** `providers`.
- Новые effects — **функциональные** (`{functional: true}`), как в `projects.effects.ts`, а не классы.
- Ошибки показывает интерсептор; точечная реакция — по `err.error.code`.
- Права — только `ProjectContextStore.can*()`; сравнений ролей в шаблонах нет.
- UUID — `string`, даты — ISO-8601 строки.
- Пути API только относительные `/api/...` (dev-proxy → `:8080`).

---

## 4. Порядок работ

### 4.1. Модели и сервисы API

**`core/models/user.model.ts`** — дополнить (тип `User` уже есть):

```ts
export interface UserCreateRequest {
  username: string; email: string; password: string;
  firstName?: string | null; lastName?: string | null;
  role: UserRole; active?: boolean;
}
export interface UserUpdateRequest {
  username: string; email: string;
  firstName?: string | null; lastName?: string | null;
  role: UserRole; active: boolean;
}
export interface ChangePasswordRequest { password: string; }
```

**`core/models/project-member.model.ts`** — дополнить:

```ts
export const PROJECT_ROLES: ProjectRole[] = ['MANAGER', 'TESTER', 'DEVELOPER'];
export interface ProjectMemberCreateRequest { projectId: string; userId: string; roleInProject: ProjectRole; }
export interface ProjectMemberUpdateRequest { roleInProject: ProjectRole; }
```

**`core/api/user.service.ts`** (новый):

```ts
list(query: { page?: number; size?: number; sort?: string }): Observable<SpringPage<User>>
getById(id: string): Observable<User>
create(body: UserCreateRequest): Observable<User>
update(id: string, body: UserUpdateRequest): Observable<User>
changePassword(id: string, body: ChangePasswordRequest): Observable<void>   // PATCH /users/{id}/password
deactivate(id: string): Observable<void>                                    // DELETE /users/{id}
```

База: `${environment.apiUrl}/repository/users`. Для `PATCH` использовать `this.http.patch(url, body)`.

**`core/api/project-member.service.ts`** (новый):

```ts
list(query: { projectId?: string; userId?: string; page?: number; size?: number; sort?: string }): Observable<PageResponse<ProjectMember>>
get(projectId: string, userId: string): Observable<ProjectMember>
create(body: ProjectMemberCreateRequest): Observable<ProjectMember>
updateRole(projectId: string, userId: string, body: ProjectMemberUpdateRequest): Observable<ProjectMember>
remove(projectId: string, userId: string): Observable<void>
```

База: `${environment.apiUrl}/repository/project-members`. Параметры — через `toHttpParams`.
`create` **не** подставляет `projectId` из контекста автоматически: `projectId` — явный аргумент вызывающего (в отличие от прогонов, где это URL-сегмент). Альтернатива — сигнатура `create(projectId, body)`, тогда убрать `projectId` из `ProjectMemberCreateRequest` через `Omit`. Выбрать один вариант и не смешивать; рекомендуется `Omit`-вариант для единообразия с волной 0.

### 4.2. NgRx: `users` (Administration)

Структура по образцу `features/projects/store/` (функциональные effects):

```
features/users/
  users.routes.ts          path: '' → UsersListComponent, 'new' → UsersFormComponent, ':userId/edit' → UsersFormComponent
  pages/users-list.component.ts
  pages/users-form.component.ts        (создание + правка + смена пароля в диалоге)
  store/users.actions.ts
  store/users.reducer.ts
  store/users.effects.ts
  store/users.selectors.ts
```

- Store name: `'users'`, entity adapter по `User.id`.
- Состояние: `{ totalElements, page, size, loading, saving, error }`.
- Actions: `loadList / loadListSuccess(page: SpringPage<User>) / loadListFailure`, `create / createSuccess / createFailure`, `update / updateSuccess / updateFailure`, `deactivate / deactivateSuccess / deactivateFailure`, `changePassword / changePasswordSuccess / changePasswordFailure`.
- Reducer для `loadListSuccess` пишет `page: page.number` (**number-стиль**, не `page.page`).
- `deactivateSuccess` → `updateOne({ id, changes: { active: false } })` (не `removeOne`: пользователь остаётся в списке).
- Effects: `switchMap` на список, `concatMap` на мутации; `catchError` → `Failure({ error: code })`.

### 4.3. NgRx: `projectMembers`

```
features/project-members/
  project-members.routes.ts    path: 'members' → ProjectMembersComponent  (монтируется в projects.routes.ts)
  pages/project-members.component.ts
  pages/member-form-dialog.component.ts     (добавление: UserPicker + роль; правка роли — inline mat-select или тот же диалог)
  store/project-member.actions.ts
  store/project-member.reducer.ts
  store/project-member.effects.ts
  store/project-member.selectors.ts
```

Ключевая особенность — **составной ключ**:

```ts
const adapter = createEntityAdapter<ProjectMember>({
  selectId: (m) => `${m.projectId}:${m.userId}`,
});
```

- Store name: `'projectMembers'`, `PageResponse<ProjectMember>` (page-стиль).
- Actions: `loadMany({ projectId, page, size })`, `create({ request })`, `updateRole({ projectId, userId, request })`, `remove({ projectId, userId })` + `*Success/*Failure`.
- `createSuccess`/`updateRoleSuccess` → `upsertOne`; `removeSuccess` → `removeOne({ id: `${projectId}:${userId}` })`.
- Effects: `loadMany` — `switchMap`; мутации — `concatMap`. Специфичная реакция: `PROJECT_MEMBER_ALREADY_EXISTS` — snackbar «Уже участник» и закрыть диалог без перезагрузки списка (обработка по `err.error.code` в компоненте через `Actions`).

**Маршрут** — добавить в `features/projects/projects.routes.ts` внутрь `:projectId`:

```ts
{
  path: 'members',
  canActivate: [projectMembersGuard],   // см. ниже
  loadChildren: () => import('../project-members/project-members.routes').then(m => m.PROJECT_MEMBERS_ROUTES),
}
```

`projectMembersGuard` (в `project-shell/project-context.guard.ts`): `ctx.canManageMembers() ? true : router.createUrlTree(['/forbidden'])`.

### 4.4. `UserPickerComponent` — `shared/pickers/user-picker/`

- Standalone, `ControlValueAccessor` (чтобы работать как `formControlName` в reactive forms).
- `@Input() excludedUserIds: string[] = []` — не показывать уже добавленных участников.
- UI: `mat-form-field` + `mat-autocomplete`; отображаемая строка: `username` + (`firstName lastName`) + `email` в подписи.
- Данные: `UserService.list({ page: 0, size: 100, sort: 'username,asc' })` **один раз** при инициализации; локальная фильтрация по подстроке в `username/email/firstName/lastName` (Б-2 нет → серверного поиска нет, это временно; пометить `// TODO(Б-2): серверный search`).
- `size: 100` — осознанный компромисс: отметить в комментарии, что при >100 пользователей пикер неполон до Б-2.
- Ошибки загрузки показывает интерсептор; пикер просто остаётся пустым.
- Не создавать `TestCasePicker`/`ProjectPicker` — волны 2 и вне MVP.

### 4.5. `ProjectContextStore` — реальный membership

В `project-context.store.ts`:

```ts
// вместо заглушки в setProject:
async loadMembership(projectId: string): Promise<void> {
  try {
    const m = await firstValueFrom(this.api.get(projectId, this.currentUser.userId()));
    this._myMembership.set(m);
  } catch {
    this._myMembership.set(null);   // 404 — owner без записи в project_members (Б-5)
  }
}
```

- `setProject` больше **не** пишет фейковый `MANAGER`; он только сохраняет проект.
- Инжектить `ProjectMemberService` в стор.
- Вызывать `loadMembership` из `projectContextGuard` **после** `setProject`, ошибку глотать (не блокировать навигацию и не уводить на `/not-found`):

```ts
map(project => { context.setProject(project); return project; }),
switchMap(p => from(context.loadMembership(p.id)).pipe(map(() => true))),
catchError(...)
```

- **Важно:** если пользователь — owner и его нет в `project_members`, `GET` вернёт `404 PROJECT_MEMBER_NOT_FOUND`. Интерсептор на 404 не редиректит, но покажет snackbar — поэтому запрос надо делать так, чтобы snackbar не мешал: либо локально гасить (сейчас интерсептор не даёт «тихого» режима), либо принять snackbar как известный шум и зафиксировать в `koda.md`. Рекомендуется добавить в интерсептор исключение по аналогии с `GET /projects/{id}`: 404 на `/repository/project-members/{uuid}/{uuid}` — пробрасывать без snackbar.
- После замены заглушки capabilities становятся реальными: `TESTER`/`DEVELOPER` теряют `canEditProject`/`canManageMembers`/`canWrite`-независимые права согласно §6.1 Конспекта 6.

### 4.6. Экран Users

`features/users/pages/users-list.component.ts`:
- Колонки: `username`, `email`, `name` (firstName + lastName), `role`, `active` (chip), `actions`.
- Действия: edit → `[routerLink]="[u.id, 'edit']"`, deactivate (confirm) → `deactivate`, смена пароля → диалог.
- Пагинатор — `mat-paginator` (SpringPage: `totalElements`, `number`).
- Кнопка «New user» → `/administration/users/new`.
- У деактивированного (`active === false`) действия deactivate не показывать.

`features/users/pages/users-form.component.ts`:
- Создание: `username`, `email`, `password`, `firstName`, `lastName`, `role` (select), `active` (checkbox/slide-toggle). Пароль — только при создании.
- Правка: без пароля; `username` редактируем (бэкенд разрешает), отдельная кнопка «Change password» → диалог с одним полем.
- Валидаторы повторить клиентски: `^[a-zA-Z0-9_.-]+$`, 3–50, email, пароль 8–100.
- После успеха — назад в список.

**Маршрут и меню:**
- `app.routes.ts`: `{ path: 'administration', loadChildren: () => import('./features/users/users.routes').then(m => m.USERS_ROUTES) }`; внутри `users.routes.ts` — `path: 'users'`.
- `main-layout.component.ts`: пункт `Users` в секции `Administration` — **включить** (убрать `class="disabled"`, `aria-disabled`, `soon`), `routerLink="/administration/users"`.
- Гейт по роли: до JWT `globalRole()` = `null`, `ADMIN` вне MVP → пункт виден всем. Зафиксировать это как временное решение (открытый пункт §15 Конспекта 6) и не изобретать клиентскую проверку роли.

### 4.7. Экран Members

`features/project-members/pages/project-members.component.ts`:
- Заголовок «Members», кнопка «Add member» — только при `ctx.canManageMembers()`.
- Таблица: `user` (username/email из мапы users), `role` (mat-select, disabled если `!canManageMembers()`), `actions` (delete).
- **Имена участников (обход Б-3):** после `loadMany` собрать уникальные `userId`, затем для отсутствующих в кэше — `UserService.getById(id)` (`forkJoin`, результат в `Map<string, User>` в компоненте или в отдельном сервисе-кэше). Не грузить всех users на каждую страницу.
  `// TODO(Б-3): заменить на batch-lookup / username в ProjectMemberResponse`.
- Смена роли: `mat-select` → `(selectionChange)` → `updateRole`; оптимистично не обновлять, ждать `updateRoleSuccess`.
- Удаление: `confirm()` → `remove`. Owner удалять нельзя — скрыть delete для `userId === project.ownerId` (иначе проект останется без владельца в UI).
- Notice при `!ctx.canWrite()` **не** показывать: управление доступом не является доменной write-операцией прогонов. Но `canManageMembers()` — обязательное условие для всех кнопок.
- Добавление: диалог `member-form-dialog` с `UserPicker` (`excludedUserIds` = текущие участники) + select роли (по умолчанию `TESTER`).

### 4.8. Shell: навигация

В `project-shell.component.ts` добавить между Runs и Settings:

```html
@if (canManageMembers()) {
  <a mat-button routerLink="members" routerLinkActive="active">
    <mat-icon>group</mat-icon> Members
  </a>
}
```

`canManageMembers = this.context.canManageMembers;` — только `can*()`, без сравнений ролей.
В `project-overview.component.ts` — быстрая ссылка «Members» под тем же условием.

---

## 5. Критерии готовности (приёмка)

1. `GET /project-members?projectId=<A>` отдаёт только участников A (Б-1 работает).
2. `/administration/users`: список с пагинацией, создание, правка, деактивация (пользователь остаётся в списке с `active=false`), смена пароля.
3. `/projects/<A>/members`: список только участников A с именами; добавление через пикер (уже добавленные не предлагаются); повторное добавление → понятное сообщение по `PROJECT_MEMBER_ALREADY_EXISTS`; смена роли сохраняется после перезагрузки страницы; удаление работает; owner без кнопки удаления.
4. Пункт `Members` в навигации shell виден только при `canManageMembers()`; прямой переход на `/projects/<A>/members` при отсутствии прав → `/forbidden` (после реального membership).
5. Deep link `/projects/<A>/members` после F5 восстанавливает контекст (guard + membership).
6. `npx tsc -p tsconfig.app.json --noEmit` — чисто; `npm run build` — успешно (warning budget допустим); `npm test -- --watch=false` — зелёные.
7. Ручной сценарий: два пользователя (`devUserId` переключить в `environment.ts` + перезапуск dev-server) — owner видит Members, второй пользователь после добавления с ролью `TESTER` видит проект, но не видит Settings/Members и кнопок прогонов.

---

## 6. Файлы: создать / изменить

**Создать**
```
core/api/user.service.ts
core/api/project-member.service.ts
shared/pickers/user-picker/user-picker.component.ts
features/users/users.routes.ts
features/users/pages/users-list.component.ts
features/users/pages/users-form.component.ts
features/users/pages/change-password-dialog.component.ts
features/users/store/users.{actions,reducer,effects,selectors}.ts
features/project-members/project-members.routes.ts
features/project-members/pages/project-members.component.ts
features/project-members/pages/member-form-dialog.component.ts
features/project-members/store/project-member.{actions,reducer,effects,selectors}.ts
```

**Изменить**
```
core/models/user.model.ts                 (+ UserCreateRequest, UserUpdateRequest, ChangePasswordRequest)
core/models/project-member.model.ts       (+ PROJECT_ROLES, Create/UpdateRequest)
features/projects/projects.routes.ts      (+ path 'members')
features/projects/project-shell/project-context.store.ts      (реальный membership, убрать заглушку)
features/projects/project-shell/project-context.guard.ts      (+ projectMembersGuard, + loadMembership)
features/projects/project-shell/project-shell.component.ts    (+ пункт Members)
features/projects/pages/project-overview.component.ts         (+ ссылка Members)
layout/main-layout/main-layout.component.ts                   (Users включить)
app.routes.ts                                                 (+ /administration)
core/interceptors/error.interceptor.ts    (+ тихий 404 для project-members/{uuid}/{uuid}) — по желанию, см. §4.5
```

**Бэкенд (единственная разрешённая правка)**
```
test-repository-service/.../repository/ProjectMemberRepository.java   (+ 3 derived-метода)
test-repository-service/.../service/ProjectMemberService.java         (фильтрация в list)
```

---

## 7. Временные обходы несогласованных гэпов (обязательно помечать TODO)

| Гэп | Обход в волне 1 | Что будет после согласования |
|---|---|---|
| Б-2: `/users` без `search` | `UserPicker` грузит `size: 100`, фильтрует локально | `search`-параметр, `mat-autocomplete` с debounce |
| Б-3: нет username/email в `ProjectMemberResponse` | `forkJoin` по `GET /users/{id}` + кэш `Map<userId, User>` | batch-lookup или поля в ответе |
| Б-9: `/users` — сырой `Page` | модель `SpringPage<User>`, в reducer `page: page.number` | унификация на `PageResponse` |
| Б-5: создатель не добавляется в участники | `loadMembership` глотает 404, `isOwner` даёт права | сервер добавляет owner в `project_members` |
| Б-8: `/projects` без фильтра по членству | не трогаем, список = ответ сервера | сервер отдаёт только доступные |

---

## 8. Грабли (проверено на волне 0)

1. **`environment.devUserId` должен быть реальным `users.id`** — иначе `USER_NOT_FOUND` на прогонах/результатах. Для проверки Members создайте второго пользователя через новый экран Users и переключите `devUserId`.
2. **Route-level `providers`.** `ProjectContextStore` объявлен в `providers` маршрута `:projectId`. Не переносить в `providedIn: 'root'` — сломается изоляция между проектами.
3. **Порядок маршрутов.** Внутри `runs` сначала `:runId/edit`, `:runId/results`, потом `:runId`. Для `members` конфликтов нет, но держать `members` до `:something`-wildcard'ов.
4. **Составной ключ в адаптере.** Без `selectId` NgRx возьмёт `entity.id`, которого нет → `undefined` ключи и битые обновления.
5. **`GET /users` — number-стиль.** `page.number`, не `page.page`. `GET /project-members` — наоборот `page.page`. Не перепутать: это разные модели (`SpringPage` / `PageResponse`).
6. **Ошибки `CreatorsNotAllowedCheck` в IDE** при `store.dispatch(SomeActions.x({...}))` — ложные, `tsc` проходит. Не «лечить» приведениями типов.
7. **Интерсептор и 404.** 404 проекта уже исключён; 404 membership нужно исключить, иначе snackbar «Project member not found» на каждом входе owner'а в проект (до Б-5).
8. **`DELETE /users/{id}` — деактивация.** Не удалять строку из стора, обновлять `active: false`.
9. **Права — только `can*()`.** `canManageMembers()` для Members, `canEditProject()` для Settings. `canWrite()` (архив) к управлению участниками не применять.
10. **Effects — функциональные.** Не копировать класс `TestRunEffects`.

---

## 9. Чек-лист исполнителя

- [ ] Б-1: репозиторий + сервис, `mvn -q clean install`, проверка curl'ом.
- [ ] Модели и два API-сервиса.
- [ ] `users` стор + список + форма + смена пароля; маршрут `/administration/users`; пункт меню включён.
- [ ] `UserPickerComponent` (CVA, `excludedUserIds`, локальный фильтр).
- [ ] `projectMembers` стор (составной ключ) + экран Members + диалог добавления + inline смена роли + удаление.
- [ ] `projectMembersGuard`, маршрут `members`, пункт в shell и в Overview.
- [ ] Реальный `loadMembership` в `ProjectContextStore`; заглушка «MANAGER» удалена.
- [ ] Тихий 404 для `project-members/{uuid}/{uuid}` в интерсепторе.
- [ ] `tsc --noEmit`, `npm run build`, `npm test -- --watch=false`.
- [ ] Ручной E2E по §5 (включая сценарий с двумя пользователями).
- [ ] Обновить `koda.md`: волна 1 выполнена, Б-1 закрыт, что осталось (Б-2/Б-3/Б-5/Б-8).
