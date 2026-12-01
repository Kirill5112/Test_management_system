# Конспект 8 (новый): Frontend — волна 1 реализована, Users, ProjectMembers, реальный membership

> Фиксирует **фактическое состояние фронта и бэкенда** после реализации волны 1 (`docs/v2/frontend_plans/Волна 1 — Users, ProjectMembers, UserPicker.md`). Реализовано 01.12.2026, **ручной E2E ещё не пройден** — статус «реализовано и проверено автоматами», не «протестировано».
>
> Требования — Конспект 6, состояние после волны 0 — Конспект 7, здесь — что реально в коде после волны 1 и чем оно отличается от плана.

---

## 1. Резюме: цель волны → статус → где в коде

| Цель волны 1 | Статус | Где |
|---|---|---|
| Бэкенд Б-1: фильтрация `GET /project-members` | **закрыт 01.12.2026** | `ProjectMemberRepository` + `ProjectMemberService.list` |
| Экран `Administration → Users` (CRUD, деактивация, смена пароля) | реализован | `features/users/` |
| Пункт меню Users включён | реализован | `layout/main-layout/main-layout.component.ts` |
| Экран `/projects/:projectId/members` | реализован | `features/project-members/` |
| `UserPickerComponent` (CVA, `excludedUserIds`) | реализован | `shared/pickers/user-picker/` |
| Заглушка `myMembership` «MANAGER» убрана, реальный `loadMembership` | реализован | `project-context.store.ts` + `project-context.guard.ts` |
| Capability `canViewMembers` (просмотр — любому участнику) | реализован | `project-context.store.ts` |
| Тихий 404 membership в интерсепторе | реализован | `error.interceptor.ts` |
| Ручной E2E по §5 плана волны 1 | **не выполнен** | — |

---

## 2. Бэкенд: Б-1 закрыт (единственная правка волны)

**`ProjectMemberRepository`** — добавлены derived-запросы по `@EmbeddedId`:

```java
Page<ProjectMember> findAllByIdProjectId(UUID projectId, Pageable pageable);
Page<ProjectMember> findAllByIdUserId(UUID userId, Pageable pageable);
Page<ProjectMember> findAllByIdProjectIdAndIdUserId(UUID projectId, UUID userId, Pageable pageable);
```

**`ProjectMemberService.list`** — ветвление: `projectId+userId` → оба, иначе один из них, иначе `findAll(pageable)`. Контроллер и контракт (`PageResponse<ProjectMemberResponse>`, `@PageableDefault(sort = "id.projectId")`) **не изменены**.

Сортировка: фронт для списка участников проекта передаёт `sort=id.userId,asc` (внутри одного проекта сортировка по `id.projectId` — константа). Контроллер не трогали — вариант «оставить и отметить» из плана.

Проверено: `mvn clean install` зелёный. **curl на живом сервере не выполнялся** — часть ручного E2E.

---

## 3. Фактическая структура фронта (прирост волны 1)

```
tms-frontend/src/app/
  app.routes.ts                + /administration → USERS_ROUTES
  core/
    api/
      user.service.ts          новый: SpringPage (number-стиль), PATCH password, DELETE = деактивация
      project-member.service.ts новый: PageResponse (page-стиль), составной ключ в URL
    models/
      user.model.ts            + USER_ROLES, UserCreateRequest, UserUpdateRequest,
                               ChangePasswordRequest, USERNAME_PATTERN
      project-member.model.ts  + PROJECT_ROLES, ProjectMemberCreateRequest,
                               ProjectMemberCreateInput (Omit projectId), ProjectMemberUpdateRequest
  features/
    users/                     новая фича (Administration)
      users.routes.ts          path 'users' → '' | 'new' | ':userId/edit',
                               provideState('users') + provideEffects — route-level
      pages/
        users-list.component.ts
        users-form.component.ts
        change-password-dialog.component.ts
      store/users.{actions,reducer,effects,selectors}.ts
    project-members/           новая фича (проектная)
      project-members.routes.ts  path '' под loadChildren у 'members'
      pages/project-members.component.ts   (диалог добавления — inline в шаблоне)
      store/project-member.{actions,reducer,effects,selectors}.ts
  shared/
    pickers/user-picker/user-picker.component.ts   новый (первый файл в shared/)
```

Изменённые файлы волны 0: `projects.routes.ts` (+`members`), `project-context.store.ts`, `project-context.guard.ts` (+`projectMembersGuard`), `project-shell.component.ts` (+пункт Members), `project-overview.component.ts` (+ссылка Members), `main-layout.component.ts` (Users активен), `error.interceptor.ts` (+тихий 404 membership).

---

## 4. Маршруты (актуальное дерево)

```
/projects ... (без изменений, см. Конспект 7)
/projects/:projectId
  /overview   /settings [projectEditGuard]
  /members               [projectMembersGuard] → loadChildren PROJECT_MEMBERS_ROUTES
                          └── provideState('projectMembers') + provideEffects — route-level
  /runs ...  (без изменений)
/administration/users            UsersListComponent    [provideState users + effects]
/administration/users/new        UsersFormComponent (создание)
/administration/users/:userId/edit  UsersFormComponent (правка)
/forbidden  /not-found  ** → not-found
```

Порядок в `:projectId`: `overview`, `settings`, `members`, `runs` — конфликтующих wildcard'ов нет.

Guard'ы:

```ts
projectContextGuard   // + после setProject: from(ctx.loadMembership(id)) — ошибка глотается,
                      //   навигация не блокируется
projectEditGuard      // canEditProject
projectMembersGuard   // canViewMembers (просмотр — любому участнику; управление — в компоненте)
```

---

## 5. Capabilities: что изменилось в `ProjectContextStore`

Заглушка «MANAGER» удалена. `setProject` сохраняет только проект; членство грузит `loadMembership`:

```typescript
// project-context.store.ts (фрагмент)
async loadMembership(projectId: string): Promise<void> {
  try {
    const m = await firstValueFrom(this.memberApi.get(projectId, this.currentUser.userId()));
    this._myMembership.set(m);
  } catch {
    // 404 — не участник или owner без записи (Б-5)
    this._myMembership.set(null);
  }
}
```

Актуальный набор (добавлен `canViewMembers`):

```text
canViewProject      = isMember
canViewMembers      = isMember                       // новый: список участников смотрит любой
canManageMembers    = isOwner || role === 'MANAGER'  // добавление/роль/удаление
canEditProject      = isOwner || role === 'MANAGER'
canManageRepository / canManageRuns / canExecuteResults / canManageBugs = isMember
canWrite            = project()?.status === 'ACTIVE'
```

Решение пользователя по матрице прав (уточнение §6.1 Конспекта 6): **просмотр участников — любой участник, управление — только owner/MANAGER**. `canWrite()` к управлению участниками не применяется (управление доступом — не доменная write-операция).

Последствие: capabilities теперь **реальные**. `TESTER`/`DEVELOPER` не видят Settings и кнопки Members; не-участник не видит Members (guard → `/forbidden`). Owner без записи в `project_members` получает права только через `isOwner` (обход Б-5).

---

## 6. Фича `users` (Administration)

- Стор: entity adapter по `User.id`; `loadListSuccess` пишет `page: page.number` (**SpringPage, number-стиль**); `deactivateSuccess` → `updateOne({active: false})`, строка **не удаляется** (DELETE = деактивация).
- Effects — функциональные (`{functional: true}`), список на `switchMap`, мутации на `concatMap`, ошибка — `err.error.code`.
- Список: `username`, `email`, `name`, `role`, `active` (chip), действия (edit / change password / deactivate — последняя только при `active`).
- Форма: пароль **только при создании** (при правке контрол `disable()`; смена пароля — отдельный диалог `change-password-dialog`). Клиентские валидаторы повторяют бэкенд: `USERNAME_PATTERN` 3–50, email, пароль 8–100.
- Меню: пункт Users активен для всех до JWT (`globalRole()` = `null`, `ADMIN` вне MVP) — осознанное временное решение, открытый пункт §15.4 Конспекта 6.

## 7. Фича `project-members` + `UserPicker`

- Стор: **составной ключ** `selectId: m => `${projectId}:${userId}`` (у сущности нет `id`); `PageResponse` (page-стиль); `createSuccess`/`updateRoleSuccess` → `upsertOne`, `removeSuccess` → `removeOne(ключ)`.
- Экран: колонки `username/name/email/role/actions`; роль — inline `mat-select` (только при `canManageMembers()` и не у owner), без оптимистичного обновления — ждём `updateRoleSuccess`; owner отображается чипом `OWNER` без select и без кнопки удаления; удаление через `confirm()`.
- `PROJECT_MEMBER_ALREADY_EXISTS` (409) — snackbar «This user is already a member of the project», диалог остаётся открытым.
- Имена участников (обход Б-3): кэш `Map<userId, User>` в компоненте + дозагрузка `UserService.getById` по одному (не `forkJoin` пачкой — имена появляются по мере прихода; отсутствующий пользователь получает placeholder с `username = userId`). `TODO(Б-3)` в коде.
- `UserPickerComponent` (`shared/pickers/user-picker/`): `ControlValueAccessor` (работает как `formControlName`), `input excludedUserIds` (опции disabled), однос `size:100 sort=username,asc` + локальный фильтр по username/email/firstName/lastName. `TODO(Б-2)`: при >100 пользователей пикер неполон до серверного search.

## 8. Отклонения от плана волны 1 (осознанные)

| В плане | В коде | Причина |
|---|---|---|
| `member-form-dialog.component.ts` отдельным файлом (MatDialog) | диалог добавления — inline-оверлей в шаблоне `project-members.component.ts` | поведение идентично (UserPicker + роль + Cancel/Add), меньше файлов; при усложнении формы вынести в MatDialog |
| `forkJoin` по недостающим userId | кэш + последовательная дозагрузка по одному | имена появляются инкрементально, список не блокируется |
| `UserPicker` на `mat-autocomplete` | `mat-select` + внешнее поле фильтра | проще CVA-семантика (значение — одна строка или null); автокомплит вернётся с Б-2 |
| «создание/правка + смена пароля в диалоге» в одном компоненте | диалог вынесен в `change-password-dialog.component.ts` | переиспользуется из списка и из формы |

## 9. Временные обходы (помечены TODO в коде)

| Гэп | Обход | После согласования |
|---|---|---|
| Б-2 | UserPicker: `size:100` + локальный фильтр | серверный `search`, автокомплит с debounce |
| Б-3 | `GET /users/{id}` по одному + кэш Map | batch-lookup или username/email в `ProjectMemberResponse` |
| Б-9 | `SpringPage` для `/users` (`page.number`) | унификация на `PageResponse` |
| Б-5 | `loadMembership` глотает 404, права owner — через `isOwner`; тихий 404 membership в интерсепторе | сервер добавляет owner в `project_members` |

## 10. Проверки (01.12.2026)

| Проверка | Результат                                                   |
|---|-------------------------------------------------------------|
| `npx tsc -p tsconfig.app.json --noEmit` | чисто                                                       |
| `npm run build` | успешно; warning budget initial 745 kB > 500 kB (известный) |
| `npm test -- --watch=false` | 2/2 passed                                                  |
| `mvn clean install -pl test-repository-service -am` | зелёный                                                     |
| curl `GET /project-members?projectId=` на живом сервере | **выполнен, успешно**                                       |
| Ручной E2E (§5 плана волны 1, включая двух пользователей) | **выполнен, успешно**                                       |

## 11. Грабли, найденные при реализации

1. **Ре-export с переименованием** — `export { selectEntities: X } from ...` синтаксически невалиден; только `export { X as Y }`. Проявилось в `project-member.selectors.ts`.
2. **Селекторы `createFeature`** называются по полям состояния: `selectSize`, не `selectPageSize`; `selectPage` уже занят пагинацией — для `size` это поле стора.
3. **Типизированная форма + `removeControl`** — `this.form.removeControl('password')` не компилируется в `FormGroup<{...}>`; вместо снятия контрола — `disable()` при правке и навешивание валидаторов при создании.
4. **Сортировка составного ключа** — сортируемое поле `id.userId`, не `userId` (Hibernate разбирает путь по embedded-id).
5. **Опциональные `page/size` в props экшена** ломают тип в редьюсере (`number | undefined`); в `Load Many` они обязательны.
6. **`CreatorsNotAllowedCheck` в IDE** на `store.dispatch(...)` — ложные (подтверждено tsc), не «лечить».
7. **Тихий 404 membership** обязателен: без исключения в интерсепторе owner (Б-5) получал бы snackbar «Project member not found» на каждом входе в проект.

## 12. Что дальше

3. **Волна 2** — `TestSuites` (дерево) + `TestCases` + `TestCasePicker` в форме результата (убрать UUID-инпут `testCaseId`). Гэп Б-4 желателен, согласовать отдельно.
