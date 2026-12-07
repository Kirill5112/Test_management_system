# План волны 5: Авторизация (JWT в Gateway), 4 этапа

> Документ для агента-исполнителя. Требования — `docs/v2/Конспект 6` (§14 «Как встроится авторизация»), roadmap — `Конспект 3` §9 (шаг 10), фактическое состояние — `Конспект 11` (волна 4) и `koda.md`.
>
> **Согласовано с пользователем (07.12.2026):**
> 1. **JWT выпускает repository-service** (вариант 1B): `POST /api/repository/auth/login|register`; Gateway только валидирует токен.
> 2. **Gateway валидирует JWT и пробрасывает identity заголовками** (вариант 2B): `X-User-Id`, `X-User-Role`; сервисы доверяют заголовкам.
> 3. **Матрица прав** из §2 — принята.
> 4. **Нужна регистрация** (`POST /auth/register`), а не только логин. Owner **автоматически** добавляется в `project_members` при создании проекта. Старые проекты без строки owner'а в участниках **игнорируются** (backfill не делаем).
> 5. **Breaking changes API** согласованы: identity-поля убираются из запросов, `projectId` становится обязательным для списков прогонов/багов, `GET /projects` фильтруется по доступу.
>
> **Не входит в волну 5:** refresh-токены, OAuth2/SSO, роли на уровне методов (`@PreAuthorize`), полноценный 2A (валидация JWT каждым сервисом), observability.

---

## 0. Цель и границы

Заменить заглушку `environment.devUserId` реальной аутентификацией:

1. Пользователь регистрируется/логинится, получает JWT.
2. Gateway не пускает без токена, валидирует подпись и срок, пробрасывает identity в сервисы.
3. Сервисы строят `ownerId`/`createdById`/`executedById`/`reporterId` из текущего пользователя, а не из тела запроса.
4. Права на проектные сущности проверяются **на сервере** по членству и `ProjectRole`.
5. Фронт: страницы `/login` и `/register`, `authInterceptor`, `authGuard`/`adminGuard`, capabilities из реальной роли, logout, секция Administration только для `ADMIN`.

После волны ни один шаблон, маршрут и NgRx-экшен не переписывается — меняются реализации четырёх швов Конспекта 6.

---

## 1. Общие решения

### 1.1. Схема

```
Angular ──Authorization: Bearer <jwt>──► Gateway :8080
                                          │ 1. permit /api/repository/auth/login|register
                                          │ 2. иначе: проверить подпись/exp
                                          │ 3. вырезать клиентские X-User-Id / X-User-Role
                                          │ 4. подставить claims в заголовки
                                          ▼
                        repository-service :8081  /  execution-service :8082
                                          │ CurrentUserFilter → CurrentUserHolder (ThreadLocal)
                                          ▼
                        контроллеры/сервисы: ownerId/createdById/... из holder,
                        доступ — ProjectAccessService по owner + project_members
```

- **JWT:** HS256, библиотека `jjwt` 0.12.x, один секрет `JWT_SECRET` у repo и gateway, TTL **8 часов**, без refresh.
- **Claims:** `sub` = userId, `role` = `UserRole`, `iat`, `exp`. Username в токен не кладём — фронт получает его из `AuthResponse.user` / `GET /auth/me`.
- **Хранение на фронте:** `localStorage` (ключ `tms.auth`), при старте — проверка `exp`.
- **Ошибки:** `ErrorResponse` (`NON_NULL`) во всех случаях, включая 401 от Gateway. Коды: `UNAUTHORIZED` (401), `INVALID_CREDENTIALS` (401), `ACCESS_DENIED` (403), `PROJECT_ARCHIVED` (409), `PROJECT_OWNER_CANNOT_BE_REMOVED` (400).
- **Идентификация сервисов:** `X-User-Id` + `X-User-Role`. `X-Username` не передаём (проблема кодировки, сервисам не нужен).

### 1.2. Матрица прав (утверждена)

| Действие | owner | MANAGER | TESTER | DEVELOPER |
|---|---|---|---|---|
| Смотреть проект и его сущности | ✔ | ✔ | ✔ | ✔ |
| Редактировать проект / участников | ✔ | ✔ | — | — |
| Управлять наборами и кейсами | ✔ | ✔ | ✔ | — (read-only) |
| Создавать/вести прогоны | ✔ | ✔ | ✔ | — (read-only) |
| Заполнять результаты | ✔ | ✔ | ✔ | — (read-only) |
| Заводить/вести баги | ✔ | ✔ | ✔ | ✔ |
| Удалять проект / прогон | ✔ | ✔ | — | — |
| Управление пользователями (`/users` write) | глобальный `ADMIN` | | | |

- `ARCHIVED` — **полный read-only**, включая баги.
- Любой участник (включая `DEVELOPER`) видит проект, наборы, кейсы, прогоны, результаты, баги и участников.
- `owner` всегда имеет права `MANAGER` и **обязан иметь строку** в `project_members` (создаётся автоматически).

### 1.3. Контракты auth

```http
POST /api/repository/auth/register        (permitAll)
{ "username": "...", "email": "...", "password": "...", "firstName": "...", "lastName": "..." }
→ 201 { "token": "<jwt>", "user": { UserResponse } }
   роль TESTER, active=true, авто-логин
   409 USERNAME_ALREADY_EXISTS | EMAIL_ALREADY_EXISTS

POST /api/repository/auth/login           (permitAll)
{ "username": "...", "password": "..." }
→ 200 { "token": "<jwt>", "user": { UserResponse } }
   401 INVALID_CREDENTIALS (неверный пароль ИЛИ active=false — сообщение одинаковое)

GET /api/repository/auth/me               (требует токен)
→ 200 UserResponse
   401 UNAUTHORIZED, если нет X-User-Id
```

Валидация регистрации: `username` 3–50, `password` 6–100, `email` валидный, `firstName`/`lastName` ≤ 100.

### 1.4. Breaking changes API (согласованы)

| Было | Стало |
|---|---|
| `ProjectCreateRequest.ownerId` | поле удалено, owner = текущий пользователь |
| `TestRunCreateRequest.createdById` | поле удалено |
| `TestResultCreateRequest.executedById`, `TestResultUpdateRequest.executedById` | поля удалены, исполнитель = текущий пользователь (и при update) |
| `BugReportCreateRequest.reporterId` | поле удалено |
| `GET /test-runs` без `projectId` | `400`, `projectId` обязателен |
| `GET /bug-reports` без `projectId` | `400`, `projectId` обязателен |
| `GET /projects` — все проекты | только проекты, где пользователь owner или участник |
| `GET /projects/{id}` любому | `403 ACCESS_DENIED` не-участнику |
| `GET /users`, `GET /users/{id}`, `GET /users/by-username/{u}` | любой аутентифицированный |
| `POST/PUT/PATCH/DELETE /users` | только `ADMIN` |

### 1.5. Этапы

| Этап | Содержание | Проверка |
|---|---|---|
| **1** | `tms-common` (identity, JWT-кодек, коды ошибок) + `test-repository-service` (auth, права, Flyway V3) | `mvn -q clean install`, smoke через curl с ручными заголовками |
| **2** | `api-gateway` (Spring Security, JWT-фильтр, инъекция заголовков) | 401 без токена, 200 с токеном, подделка заголовков игнорируется |
| **3** | `test-execution-service` (identity из holder, Feign-релей, права на runs/results/bugs) | E2E через Gateway после этапов 1–3 |
| **4** | `tms-frontend` (AuthService, интерсептор, guards, login/register, capabilities, UI) | `npm run build`, ручной E2E §6 |

---

## 2. Этап 1 — `tms-common` + `test-repository-service`

### 2.1. `tms-common`: коды ошибок и исключения

`ErrorCode` — добавить:

```java
UNAUTHORIZED("UNAUTHORIZED"),
INVALID_CREDENTIALS("INVALID_CREDENTIALS"),
ACCESS_DENIED("ACCESS_DENIED"),
PROJECT_ARCHIVED("PROJECT_ARCHIVED"),
PROJECT_OWNER_CANNOT_BE_REMOVED("PROJECT_OWNER_CANNOT_BE_REMOVED");
```

Новые исключения (наследники `ApiException`, обрабатываются существующим `GlobalExceptionHandler`):

```java
public class UnauthorizedException extends ApiException {   // 401
    public UnauthorizedException(ErrorCode code, String message) {
        super(HttpStatus.UNAUTHORIZED, code.getCode(), message);
    }
}
public class ForbiddenException extends ApiException {      // 403
    public ForbiddenException(String message) {
        super(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED.getCode(), message);
    }
}
```

### 2.2. `tms-common`: `CurrentUserHolder` + `CurrentUserFilter`

```java
// org.learn.security.CurrentUser
public record CurrentUser(UUID id, UserRole role) {}

// org.learn.security.CurrentUserHolder
public final class CurrentUserHolder {
    private static final ThreadLocal<CurrentUser> HOLDER = new ThreadLocal<>();
    public static void set(CurrentUser user) { HOLDER.set(user); }
    public static CurrentUser get() { return HOLDER.get(); }
    public static CurrentUser require() {
        CurrentUser u = HOLDER.get();
        if (u == null) throw new UnauthorizedException(ErrorCode.UNAUTHORIZED, "Authentication required");
        return u;
    }
    public static void clear() { HOLDER.remove(); }
}
```

`CurrentUserFilter implements Filter` (jakarta.servlet):

- пропускает `/actuator/**` (healthcheck без заголовков);
- если `X-User-Id` и `X-User-Role` есть и валидны — `CurrentUserHolder.set(new CurrentUser(UUID.fromString(...), UserRole.valueOf(...)))`;
- невалидный UUID/роль — **не** ставить holder (пусть домен вернёт 401), залогировать `warn`;
- `finally` — `CurrentUserHolder.clear()` (обязательно: пул потоков Tomcat).

Регистрация — в `CommonAutoConfiguration`:

```java
@Bean
public FilterRegistrationBean<CurrentUserFilter> currentUserFilter() {
    var reg = new FilterRegistrationBean<>(new CurrentUserFilter());
    reg.setOrder(Ordered.HIGHEST_PRECEDENCE + 10);
    reg.addUrlPatterns("/*");
    return reg;
}
```

`@ConditionalOnWebApplication(SERVLET)` уже стоит на классе — Gateway (MVC) тоже servlet, но он **не зависит** от `tms-common`, поэтому фильтр там не появится (см. этап 2 — gateway получит зависимость ради `JwtTokenCodec`; фильтр в gateway безвреден, но можно исключить его через `@ConditionalOnMissingBean` или профиль).

### 2.3. `tms-common`: JWT-кодек

Зависимость в `tms-common/pom.xml`:

```xml
<dependency><groupId>io.jsonwebtoken</groupId><artifactId>jjwt-api</artifactId><version>0.12.6</version></dependency>
<dependency><groupId>io.jsonwebtoken</groupId><artifactId>jjwt-impl</artifactId><version>0.12.6</version><scope>runtime</scope></dependency>
<dependency><groupId>io.jsonwebtoken</groupId><artifactId>jjwt-jackson</artifactId><version>0.12.6</version><scope>runtime</scope></dependency>
```

```java
// org.learn.security.JwtClaims
public record JwtClaims(UUID userId, UserRole role, Instant expiresAt) {}

// org.learn.security.JwtTokenCodec — plain class, НЕ @Component (регистрируется бином в сервисах)
public class JwtTokenCodec {
    private final SecretKey key;
    private final Duration ttl;

    public JwtTokenCodec(String secret, Duration ttl) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.ttl = ttl;
    }

    public String issue(UUID userId, UserRole role) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(userId.toString())
                .claim("role", role.name())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)))
                .signWith(key)
                .compact();
    }

    public JwtClaims parse(String token) {   // бросает JwtException
        Claims c = Jwts.parser().verifyWith(key).build()
                .parseSignedClaims(token).getPayload();
        return new JwtClaims(
                UUID.fromString(c.getSubject()),
                UserRole.valueOf(c.get("role", String.class)),
                c.getExpiration().toInstant());
    }
}
```

Секрет HS256 — **минимум 32 байта**, иначе `WeakKeyException`.

### 2.4. `test-repository-service`: конфигурация JWT

`application.yml`:

```yaml
security:
  jwt:
    secret: ${JWT_SECRET:dev-only-secret-change-me-32-bytes-minimum}
    ttl: PT8H
```

```java
@ConfigurationProperties(prefix = "security.jwt")
public record JwtProperties(String secret, Duration ttl) {}

@Configuration
@EnableConfigurationProperties(JwtProperties.class)
public class JwtConfig {
    @Bean
    public JwtTokenCodec jwtTokenCodec(JwtProperties props) {
        return new JwtTokenCodec(props.secret(), props.ttl());
    }
}
```

### 2.5. `test-repository-service`: auth API

DTO (`dto/auth/`):

```java
public record LoginRequest(@NotBlank String username, @NotBlank String password) {}
public record RegisterRequest(
        @NotBlank @Size(min = 3, max = 50) String username,
        @NotBlank @Email String email,
        @NotBlank @Size(min = 6, max = 100) String password,
        @Size(max = 100) String firstName,
        @Size(max = 100) String lastName) {}
public record AuthResponse(String token, UserResponse user) {}
```

`AuthService`:

- `register`: проверки `existsByUsername` / `existsByEmail` (существующие коды 409) → `User` с `role=TESTER`, `active=true`, `passwordHash=encoder.encode(password)` → save → `token = jwt.issue(id, role)`.
- `login`: `findByUsername` → если нет или `!active` или `!encoder.matches(...)` → `UnauthorizedException(INVALID_CREDENTIALS, "Invalid username or password")` (одинаковое сообщение — не раскрываем существование пользователя).
- `me`: `CurrentUserHolder.require()` → `userService.getById(id)`.

`AuthController` (`@RequestMapping("/auth")`): `POST /register` → 201, `POST /login` → 200, `GET /me` → 200.

Через Gateway: `/api/repository/auth/**` (StripPrefix=2 → `/auth/**`).

### 2.6. `test-repository-service`: проект и авто-членство owner'а (Б-5)

1. `ProjectCreateRequest` — удалить `ownerId` и `@NotNull UUID ownerId`.
2. `ProjectMapper.toEntity` — `@Mapping(target = "ownerId", ignore = true)`.
3. `ProjectService.create`:

```java
public ProjectResponse create(ProjectCreateRequest request) {
    if (projectRepository.existsByKey(request.key())) throw new ConflictException(...);
    UUID ownerId = CurrentUserHolder.require().id();

    Project project = projectMapper.toEntity(request);
    project.setOwnerId(ownerId);
    project.setStatus(ProjectStatus.ACTIVE);
    Project saved = projectRepository.save(project);

    ProjectMember owner = new ProjectMember();
    owner.setId(new ProjectMemberId(saved.getId(), ownerId));
    owner.setRoleInProject(ProjectRole.MANAGER);
    memberRepository.save(owner);

    return projectMapper.toResponse(saved);
}
```

Оба `save` — в одной `@Transactional` (класс уже `@Transactional`). Это закрывает Б-5 и делает owner'а assignee-совместимым.

### 2.7. `test-repository-service`: список проектов по доступу (Б-8)

`ProjectRepository`:

```java
@Query("""
    select p from Project p
    where (:status is null or p.status = :status)
      and (p.ownerId = :userId
           or exists (select 1 from ProjectMember pm
                      where pm.id.projectId = p.id and pm.id.userId = :userId))
    """)
Page<Project> findAccessible(UUID userId, ProjectStatus status, Pageable pageable);
```

`ProjectService.findAll` — `userId = CurrentUserHolder.require().id()`, вызов `findAccessible`.

> Если Postgres/Hibernate ругнётся на `:status is null` (неопределённый тип enum) — разбить на два derived/JPQL метода: с `status` и без.

### 2.8. `test-repository-service`: `ProjectAccessService`

```java
@Service
@RequiredArgsConstructor
public class ProjectAccessService {
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository memberRepository;

    public Project requireProject(UUID projectId);          // 404 PROJECT_NOT_FOUND
    public void requireMember(UUID projectId);              // owner || строка в project_members, иначе 403
    public void requireManager(UUID projectId);             // owner || role MANAGER, иначе 403
    public void requireRepositoryWrite(UUID projectId);     // ACTIVE + owner/MANAGER/TESTER
    public void requireWrite(UUID projectId);               // ACTIVE + любой участник (баги)
    public void requireAdmin();                             // holder.role == ADMIN, иначе 403
}
```

Правила:

- нет `CurrentUserHolder` → `401 UNAUTHORIZED`;
- проект не найден → `404 PROJECT_NOT_FOUND`;
- `ARCHIVED` для write → `409 PROJECT_ARCHIVED` («Project is archived»);
- нет прав → `403 ACCESS_DENIED`.

### 2.9. `test-repository-service`: применение проверок

| Контроллер / сервис | Проверка |
|---|---|
| `ProjectController.create` | любой аутентифицированный (owner из holder) |
| `ProjectController.list` | фильтр в запросе (см. 2.7) |
| `ProjectController.getById`, `getByKey` | `requireMember` |
| `ProjectController.update` | `requireManager` |
| `ProjectController.delete` | `requireManager` |
| `ProjectMemberController.list`, `getById` | `requireMember(projectId)`; `list` без `projectId` → 400 |
| `ProjectMemberController.create/update/delete` | `requireManager(projectId)` |
| `ProjectMemberService.delete` | если `userId == project.ownerId` → `400 PROJECT_OWNER_CANNOT_BE_REMOVED` |
| `TestSuiteService.list/getById` | `requireMember(projectId)` (для `getById` — проект набора) |
| `TestSuiteService.create/update/delete` | `requireRepositoryWrite(projectId)` |
| `TestCaseService.list/getById` | `requireMember(projectId)` (для `getById` — проект через `suiteId`) |
| `TestCaseService.create/update/move/delete` | `requireRepositoryWrite(projectId)` |
| `UserController` GET (`list`, `{id}`, `by-username`) | любой аутентифицированный (`CurrentUserHolder.require()`) |
| `UserController` POST/PUT/PATCH/DELETE | `requireAdmin()` |

Примечания:

- `GET /project-members/{projectId}/{userId}` теперь требует членства **вызывающего**; фронт для не-участника получит 403 → `/forbidden` (ожидаемо).
- `GET /users` нужен пикерам и `UserDirectoryService` — доступен всем аутентифицированным.
- `TestCaseService` больше не валидирует `createdById` (поле уходит из DTO); `createdById = CurrentUserHolder.require().id()`.

### 2.10. Flyway V3 — seed admin

`V3__seed_admin.sql`:

```sql
INSERT INTO users (id, username, email, password_hash, first_name, last_name, role, active)
VALUES ('00000000-0000-0000-0000-0000000000ad',
        'admin', 'admin@tms.local',
        '<BCRYPT-ХЕШ ПАРОЛЯ admin123>',
        'System', 'Administrator', 'ADMIN', TRUE)
ON CONFLICT DO NOTHING;
```

- Хеш **сгенерировать** через `new BCryptPasswordEncoder().encode("admin123")` (scratch-тест или `jshell` с `spring-security-crypto`), вставить в миграцию и **проверить логином** `admin / admin123`.
- Backfill owner→member **не делаем** (решение пользователя: старые проекты игнорируем).
- `ddl-auto: validate` не трогаем.

### 2.11. Проверка этапа 1

```powershell
mvn -q clean install

# без заголовков — 401
curl -i http://localhost:8081/projects
# с ручными заголовками (gateway ещё не готов)
curl -i -H "X-User-Id: <uuid>" -H "X-User-Role: TESTER" http://localhost:8081/projects

# register / login / me
curl -s -X POST http://localhost:8081/auth/register -H "Content-Type: application/json" `
  -d '{"username":"tester1","email":"tester1@tms.local","password":"secret1","firstName":"Test","lastName":"One"}'
curl -s -X POST http://localhost:8081/auth/login -H "Content-Type: application/json" `
  -d '{"username":"tester1","password":"secret1"}'
```

Ожидаемо: регистрация → 201 с токеном; повторная → 409; неверный пароль → 401 `INVALID_CREDENTIALS`; `GET /projects` без заголовков → 401; создание проекта → owner появляется в `project_members` с `MANAGER`; чужой проект → 403.

---

## 3. Этап 2 — `api-gateway`

> Gateway — **servlet** (`spring-cloud-starter-gateway-server-webmvc`), поэтому Security — обычный servlet `SecurityFilterChain`, не reactive.

### 3.1. Зависимости

- `spring-boot-starter-security`
- `tms-common` (ради `JwtTokenCodec`, `ErrorResponse`, `ErrorCode`)

`tms-common` в gateway тянет `GlobalExceptionHandler` и `CurrentUserFilter` (servlet autoconfig) — безвредно. Если фильтр мешает — исключить через `@ConditionalOnMissingBean`/property.

### 3.2. `application.yml`

```yaml
security:
  jwt:
    secret: ${JWT_SECRET:dev-only-secret-change-me-32-bytes-minimum}
    ttl: PT8H
```

Секрет **обязан совпадать** с repository-service, иначе все токены невалидны.

### 3.3. `SecurityConfig`

```java
@Bean
SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthFilter jwtFilter) throws Exception {
    return http
        .csrf(AbstractHttpConfigurer::disable)
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a
            .requestMatchers(
                "/api/repository/auth/login",
                "/api/repository/auth/register",
                "/actuator/**",
                "/error")
            .permitAll()
            .anyRequest().authenticated())
        .exceptionHandling(e -> e.authenticationEntryPoint(unauthorizedEntryPoint()))
        .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class)
        .build();
}
```

### 3.4. `JwtAuthFilter` + подмена заголовков

`OncePerRequestFilter`:

1. Нет `Authorization: Bearer ...` → пропустить цепочку (защищённые пути получит 401 от `AuthenticationEntryPoint`).
2. `codec.parse(token)` → `JwtClaims`; `JwtException` (истёк/подпись/формат) → **401 JSON** `ErrorResponse` с `code=UNAUTHORIZED`, `path=requestURI`.
3. Обернуть запрос в `HttpServletRequestWrapper`, который:
   - **скрывает** входящие `X-User-Id`, `X-User-Role` (нельзя подделать);
   - возвращает `X-User-Id = claims.userId`, `X-User-Role = claims.role`.
   Реализовать через override `getHeader`, `getHeaders`, `getHeaderNames`.
4. Положить `UsernamePasswordAuthenticationToken` в `SecurityContextHolder` (principal — `CurrentUser`/id, authority `ROLE_<role>`).
5. `chain.doFilter(wrapped, response)`.

`AuthenticationEntryPoint` — тот же JSON-формат (`timestamp, status=401, error="Unauthorized", code=UNAUTHORIZED, message, path`), `Content-Type: application/json;charset=UTF-8`.

### 3.5. Проверка этапа 2

```powershell
# 401 без токена
curl -i http://localhost:8080/api/repository/projects
# 200 с токеном
curl -i -H "Authorization: Bearer <jwt>" http://localhost:8080/api/repository/projects
# подделка заголовка не работает: X-User-Id игнорируется, claims побеждают
curl -i -H "Authorization: Bearer <jwt user A>" -H "X-User-Id: <user B>" http://localhost:8080/api/repository/projects
# login/register доступны без токена
curl -i -X POST http://localhost:8080/api/repository/auth/login -H "Content-Type: application/json" -d '{"username":"admin","password":"admin123"}'
```

---

## 4. Этап 3 — `test-execution-service`

### 4.1. Feign-релей identity

`FeignConfig`:

```java
@Bean
RequestInterceptor currentUserRelay() {
    return template -> {
        CurrentUser u = CurrentUserHolder.get();
        if (u != null) {
            template.header("X-User-Id", u.id().toString());
            template.header("X-User-Role", u.role().name());
        }
    };
}
```

Без этого после этапа 1 Feign-вызовы в repo получат 401. Holder заполняется `CurrentUserFilter` в потоке HTTP-запроса, поэтому релей работает автоматически.

### 4.2. Feign-клиенты

`ProjectClient`:

```java
@GetMapping("/projects/{id}")
ProjectSummary getById(@PathVariable("id") UUID id);   // было void

public record ProjectSummary(UUID id, ProjectStatus status, UUID ownerId) {}
```

`ProjectMemberClient`:

```java
@GetMapping("/project-members/{projectId}/{userId}")
ProjectMemberDto get(@PathVariable("projectId") UUID projectId,
                     @PathVariable("userId") UUID userId);   // было void

public record ProjectMemberDto(UUID projectId, UUID userId, ProjectRole roleInProject) {}
```

`UserClient` — **удалить** (проверки `createdById`/`executedById`/`reporterId` больше не нужны).

Обработка ошибок Feign (правило §8.4: `NotFound` до `FeignException`):

- `ProjectClient` 404 → `PROJECT_NOT_FOUND`;
- `ProjectMemberClient` 404 → `403 ACCESS_DENIED` (не участник);
- прочие `FeignException` → `503 REPOSITORY_UNAVAILABLE`.

### 4.3. `ExecutionAccessService`

```java
@Service
@RequiredArgsConstructor
public class ExecutionAccessService {
    private final ProjectClient projectClient;
    private final ProjectMemberClient memberClient;

    public ProjectSummary requireProject(UUID projectId);        // 404
    public void requireMember(UUID projectId);                   // owner || member
    public void requireRunManager(UUID projectId);               // owner || MANAGER || TESTER
    public void requireManager(UUID projectId);                  // owner || MANAGER
    public void requireActive(ProjectSummary project);           // ARCHIVED → 409 PROJECT_ARCHIVED
}
```

`CurrentUserHolder.require().id()` — текущий пользователь.

### 4.4. DTO без identity-полей

- `TestRunCreateRequest` — удалить `createdById`;
- `TestResultCreateRequest`, `TestResultUpdateRequest` — удалить `executedById`;
- `BugReportCreateRequest` — удалить `reporterId`.

MapStruct-мапперам добавить `@Mapping(target = "...", ignore = true)` для удалённых полей; значения ставить в сервисах из holder.

### 4.5. `TestRunService` / `TestRunController`

| Операция | Правило |
|---|---|
| `create` | `requireProject` → `requireActive` → `requireRunManager`; `createdById = holder.id()`; статус `CREATED` |
| `list` | `projectId` обязателен (400), `requireMember` |
| `getById` | загрузить run → `requireMember(run.projectId)` |
| `update` | `CREATED` + `requireRunManager` + `requireActive` |
| `delete` | `CREATED` + `requireManager` + `requireActive` |
| `start` | `CREATED` + `requireRunManager` + `requireActive` |
| `complete` | `IN_PROGRESS` + `requireRunManager` + `requireActive`; Kafka `triggeredBy = holder.id()` |
| `abort` | `CREATED/IN_PROGRESS` + `requireRunManager` + `requireActive` |

`validateProjectExists` заменяется на `requireProject`; `validateUserExists(createdById)` удаляется.

### 4.6. `TestResultService`

| Операция | Правило |
|---|---|
| `create` | run `IN_PROGRESS`; `requireMember(run.projectId)` + `requireRunManager` + `requireActive`; `executedById = holder.id()` |
| `update` | run `IN_PROGRESS` + те же права; `executedById = holder.id()` (кто правил — тот исполнитель) |
| `delete` | run `IN_PROGRESS` + те же права |
| `list`, `summary`, `getById` | `requireMember(projectId)` (проект через run) |

`validateUserExists(executedById)` удаляется.

### 4.7. `BugReportService`

| Операция | Правило |
|---|---|
| `create` | `requireProject` → `requireActive` → `requireMember`; `reporterId = holder.id()`; `assigneeId` — только участник проекта (существующая проверка через `ProjectMemberClient`, теперь возвращает DTO) |
| `update` | `requireActive` + `requireMember` |
| `delete` | `requireActive` + `requireMember` |
| `list` | `projectId` обязателен (400), `requireMember` |
| `getById` | `requireMember(bug.projectId)` |

`validateUserExists(reporterId)` удаляется. `resolvedAt`-логика не меняется.

### 4.8. Проверка этапа 3

После этапов 1–3 полный E2E через Gateway:

1. Login → создать проект (owner auto-member).
2. Добавить второго пользователя участником.
3. Создать прогон, стартовать, внести результаты, завершить → `audit_log`.
4. DEVELOPER: видит всё, но создание прогона/результата → 403; создание бага → 200.
5. ARCHIVED: любая запись → 409 `PROJECT_ARCHIVED`.
6. Чужой проект (не участник) → 403 на любом endpoint.

---

## 5. Этап 4 — `tms-frontend`

### 5.1. `AuthService` (`core/auth/auth.service.ts`)

- signals: `token`, `user` (`User | null`), `isAuthenticated` (computed по `exp`);
- `login(username, password)` → `POST ${environment.apiUrl}/repository/auth/login`;
- `register(input)` → `POST .../register` (авто-логин: сервер сразу вернул токен);
- `logout()` → очистка `localStorage` + сигналов;
- `hydrate()` при старте: прочитать `tms.auth`, проверить `exp`, иначе очистить;
- хранение: `localStorage['tms.auth'] = JSON.stringify({ token, user })`;
- декод claims (`sub`, `role`, `exp`) — для проверки срока; `userId`/`role` — из `user` (надёжнее, чем парсить payload).

### 5.2. `authInterceptor`

```ts
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const isAuthEndpoint = /\/repository\/auth\/(login|register)$/.test(req.url);
  const token = auth.token();
  return next(token && !isAuthEndpoint
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req);
};
```

Порядок в `app.config.ts`: `withInterceptors([authInterceptor, errorInterceptor])` — 401 обрабатывается до snackbar.

### 5.3. `errorInterceptor` — 401

```ts
if (err.status === 401) {
  const isAuthCall = /\/repository\/auth\/(login|register)$/.test(req.url);
  if (!isAuthCall) {
    auth.logout();
    void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
  }
  return throwError(() => err);          // без snackbar
}
```

403 → `/forbidden` (как сейчас); 404 проекта и membership — как сейчас.

### 5.4. Guards

```ts
export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated()
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.user()?.role === 'ADMIN' ? true : router.createUrlTree(['/forbidden']);
};
```

### 5.5. Страницы `/login` и `/register`

- standalone-компоненты **вне** `MainLayout` (top-level маршруты в `app.routes.ts`);
- Material card + reactive form;
- `/login`: username/password; кнопка «Register» → `/register`;
- `/register`: username, email, password, firstName, lastName; после успеха — сразу в `/projects` (авто-логин);
- ошибки 401/409 — сообщение на форме (интерсептор для auth-эндпоинтов не показывает snackbar);
- `returnUrl` из query — редирект после логина.

Маршруты:

```ts
{ path: 'login', loadComponent: ... },
{ path: 'register', loadComponent: ... },
{
  path: '',
  component: MainLayoutComponent,
  canActivate: [authGuard],
  children: [
    ...,
    { path: 'administration', canActivate: [adminGuard], loadChildren: ... },
  ],
},
```

### 5.6. `CurrentUserService`

```ts
@Injectable({ providedIn: 'root' })
export class CurrentUserService {
  private readonly auth = inject(AuthService);
  readonly userId = computed(() => this.auth.user()?.id ?? '');
  isAuthenticated(): boolean { return this.auth.isAuthenticated(); }
  globalRole(): UserRole | null { return this.auth.user()?.role ?? null; }
}
```

- удалить `environment.devUserId` из `environment.ts` и из `CurrentUserService`;
- `userId` остаётся сигналом (`ProjectContextStore` вызывает `userId()`).

### 5.7. API-сервисы — убрать identity-поля

| Файл | Что удалить |
|---|---|
| `core/api/project.service.ts` | `ownerId: this.currentUser.userId()` из `create`; `ownerId` из `ProjectListQuery` |
| `core/api/test-run.service.ts` | `createdById` из `create` |
| `core/api/test-result.service.ts` | `executedById` из `create` **и** `update` |
| `core/api/bug-report.service.ts` | `reporterId` из `create` |
| `core/api/test-case.service.ts` | `createdById` из `create` |

Заодно убрать неиспользуемые `inject(CurrentUserService)`.

### 5.8. `ProjectContextStore` — capabilities по матрице

```ts
private readonly managerOrTester = computed(() =>
  this.isOwner() || this.role() === 'MANAGER' || this.role() === 'TESTER');

readonly canManageRepository = this.managerOrTester;   // DEVELOPER read-only
readonly canManageRuns = this.managerOrTester;
readonly canExecuteResults = this.managerOrTester;
readonly canManageBugs = computed(() => this.isMember());   // все роли
readonly canWrite = computed(() => this._project()?.status === 'ACTIVE');
```

`canManageMembers`, `canEditProject`, `canViewMembers`, `canViewProject` — без изменений (owner || MANAGER).

### 5.9. UI

- `MainLayout`: в тулбаре — `username` + роль, кнопка logout (иконка `logout`), `auth.logout()` → `/login`.
- Сайдбар: секция Administration — только `@if (currentUser.globalRole() === 'ADMIN')`.
- `ProjectContextStore.loadMembership` — оставить как есть: 404/403 → `myMembership = null`; после enforcement не-участник получает 403 на проекте раньше (guard).
- Убрать заглушечные комментарии про «волна 5».

### 5.10. Проверка этапа 4

```powershell
$env:PATH = "C:\Users\Kirill\AppData\Roaming\fnm\node-versions\v24.22.3\installation;" + $env:PATH
npm run build
npm test -- --watch=false
```

`ng build` — без ошибок и без warning по budget (текущий факт 753.83 kB, лимит 800 kB).

---

## 6. Ручной E2E (чек-лист)

1. Открыть `http://localhost:4200` → редирект на `/login`.
2. Зарегистрировать `tester1` → авто-логин → `/projects` пуст.
3. Создать проект → owner виден в Members с ролью MANAGER (авто-членство).
4. Logout → login `tester1` → проект на месте.
5. `admin / admin123` → секция Administration видна; создать `dev1` с ролью DEVELOPER.
6. `dev1`: проект виден; кнопки создания прогона/результата/набора/кейса скрыты; баг создать может.
7. `tester1`: добавить `dev1` в участники; owner нельзя удалить (кнопки нет / 400 при прямом запросе).
8. Deep link на чужой проект (`/projects/<uuid>/overview`) → `/forbidden`.
9. Прогон: создать → старт → результат → завершить → статистика; `audit_log` пополнился.
10. Архив проекта: кнопки записи скрыты; прямой API-запрос → 409 `PROJECT_ARCHIVED`.
11. Истёкший/битый токен (подменить в localStorage) → 401 → `/login?returnUrl=...`.
12. Запрос с валидным токеном и поддельным `X-User-Id` → данные по claims, подделка игнорируется.

---

## 7. Риски и принятые компромиссы

| Риск | Решение |
|---|---|
| **2B:** прямой доступ к `:8081`/`:8082` в обход Gateway позволяет подделать `X-User-Id` | Принято осознанно (простота). В dev сервисы слушают localhost; позже переход на 2A без изменения доменного кода — меняется только слой чтения identity |
| Секрет JWT разошёлся у repo и gateway | Один env `JWT_SECRET` для обоих; dev-default в обоих `application.yml`; при старте проверить логином |
| Seed admin с неверным BCrypt-хешем | Хеш генерируется кодом и проверяется логином `admin/admin123` до коммита |
| Старые проекты без строки owner'а в участниках | Игнорируются (решение пользователя); новые проекты — авто-членство |
| `GET /users` стал требовать токен | Все вызовы фронта идут через `authInterceptor`; Feign — через релей |
| Kafka consumer (`TestRunFinishedListener`) без identity | Ему identity не нужна: событие уже содержит `triggeredBy` |
| 401 на `/error` (ошибка внутри gateway) | `/error` в `permitAll` |
| `X-Username` с не-ASCII | Не передаём; username фронт берёт из `AuthResponse.user` |

---

## 8. Порядок работ

1. **Этап 1** — `tms-common` + `test-repository-service`; проверка `mvn install` + curl-smoke.
2. **Этап 2** — `api-gateway`; проверка 401/200/подмены заголовков.
3. **Этап 3** — `test-execution-service`; полный E2E через Gateway.
4. **Этап 4** — `tms-frontend`; `ng build` + ручной E2E §6.

В `update_plan` на старте отражён **только этап 1**; этапы 2–4 добавляются в план по мере завершения предыдущего (источник истины — этот документ).
