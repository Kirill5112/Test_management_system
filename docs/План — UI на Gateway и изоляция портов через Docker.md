# План — единая точка входа: UI на Gateway + изоляция портов через Docker

> Цель: браузер обращается **только на один порт `:8080`**, где `api-gateway` отдаёт
> Angular-статику и маршрутизирует `/api/**` на бизнес-сервисы. Остальные порты
> (Eureka, repo, exec, Postgres, Kafka) изолированы Docker-сетью и с хоста недоступны.
>
> Два независимых, но дополняющих друг друга механизма:
> - **frontend-maven-plugin** — UI становится частью jar'а Gateway (один артефакт, один порт для UI+API);
> - **Docker-изоляция** — наружу публикуется только `:8080`, остальные сервисы видны только внутри docker-сети.

---

## 0. Предпосылки (проверить до начала)

- [ ] Node/npm доступны для локальной разработки (`fnm`, версия из `tms-frontend/.node-version` = `24`).
- [ ] `tms-frontend/package-lock.json` существует (нужен для `npm ci`).
- [ ] Выход Angular 22: `tms-frontend/dist/tms-frontend/browser/` (после `npm run build`).
- [ ] `api-gateway` собран на `spring-cloud-starter-gateway-server-webmvc` → Spring MVC, **может** отдавать статику.
- [ ] `environment.apiUrl = '/api'` (относительный) — менять **не нужно**, same-origin.
- [ ] Понимать: frontend-maven-plugin решает только «UI+API на одном порту». Инфраструктуру (Postgres/Kafka/Eureka/сервисы) он не поднимает — это делает Docker.

---

## Этап 1. frontend-maven-plugin в `api-gateway/pom.xml`

`tms-frontend` — не Maven-модуль, поэтому плагин добавляется в модуль, который раздаёт статику (`api-gateway`), с `workingDirectory` наружу.

### 1.1. Свойства

```xml
<properties>
    <frontend.dir>${project.basedir}/../tms-frontend</frontend.dir>
    <frontend.dist>${frontend.dir}/dist/tms-frontend/browser</frontend.dist>
    <node.version>v24.22.3</node.version>
    <npm.version>11.19.1</npm.version>
    <skip.frontend>false</skip.frontend>
</properties>
```

> `node.version`/`npm.version` держать синхронно с `tms-frontend/.node-version` и `packageManager`.

### 1.2. Профиль `with-frontend` (opt-in)

```xml
<profiles>
    <profile>
        <id>with-frontend</id>
        <build>
            <plugins>
                <plugin>
                    <groupId>com.github.eirslett</groupId>
                    <artifactId>frontend-maven-plugin</artifactId>
                    <version>1.15.1</version>
                    <configuration>
                        <workingDirectory>${frontend.dir}</workingDirectory>
                        <installDirectory>${project.build.directory}/frontend</installDirectory>
                        <skip>${skip.frontend}</skip>
                    </configuration>
                    <executions>
                        <execution>
                            <id>install-node-and-npm</id>
                            <phase>generate-resources</phase>
                            <goals><goal>install-node-and-npm</goal></goals>
                            <configuration>
                                <nodeVersion>${node.version}</nodeVersion>
                                <npmVersion>${npm.version}</npmVersion>
                            </configuration>
                        </execution>
                        <execution>
                            <id>npm-ci</id>
                            <phase>generate-resources</phase>
                            <goals><goal>npm</goal></goals>
                            <configuration>
                                <arguments>ci --no-audit --no-fund --prefer-offline</arguments>
                            </configuration>
                        </execution>
                        <execution>
                            <id>npm-build</id>
                            <phase>generate-resources</phase>
                            <goals><goal>npm</goal></goals>
                            <configuration>
                                <arguments>run build -- --configuration production</arguments>
                            </configuration>
                        </execution>
                    </executions>
                </plugin>

                <plugin>
                    <groupId>org.apache.maven.plugins</groupId>
                    <artifactId>maven-resources-plugin</artifactId>
                    <executions>
                        <execution>
                            <id>copy-angular-dist</id>
                            <phase>process-classes</phase>
                            <goals><goal>copy-resources</goal></goals>
                            <configuration>
                                <outputDirectory>${project.build.outputDirectory}/static</outputDirectory>
                                <resources>
                                    <resource>
                                        <directory>${frontend.dist}</directory>
                                        <filtering>false</filtering>
                                    </resource>
                                </resources>
                            </configuration>
                        </execution>
                    </executions>
                </plugin>
            </plugins>
        </build>
    </profile>
</profiles>
```

### 1.3. Почему `process-classes`, а не `prepare-package`

`spring-boot:run` выполняет lifecycle до `test-compile`, `mvn package` — до `package`.
`process-classes` — самая ранняя фаза после `compile`, которая работает в обоих случаях.
Иначе при `spring-boot:run` и запуске из IDEA статика в `target/classes/static` не появится.

### 1.4. Критерий готовности

- [ ] `mvn -Pwith-frontend -pl api-gateway -am clean package` проходит без ошибок.
- [ ] `jar tf api-gateway/target/api-gateway-0.0.1-SNAPSHOT.jar | Select-String "static/index.html"` находит файл.
- [ ] Без профиля `mvn package` работает как раньше (фронт не трогается).

---

## Этап 2. SPA fallback в Gateway

Angular использует path-routing, прямой заход на `/projects/:id/runs` должен отдавать `index.html`, а не 404. API-роуты при этом не подменяются.

### 2.1. Новый класс `api-gateway/.../config/SpaWebConfig.java`

```java
@Configuration
public class SpaWebConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String path, Resource location) throws IOException {
                        Resource requested = location.createRelative(path);
                        if (requested.exists() && requested.isReadable()) {
                            return requested;
                        }
                        if (path.startsWith("api/") || path.startsWith("actuator/")) {
                            return null;               // API/actuator не подменяем
                        }
                        if (path.contains(".")) {
                            return null;               // честный 404 для несуществующего файла
                        }
                        return new ClassPathResource("static/index.html");
                    }
                });
    }
}
```

> API-роуты не пострадают: `RoutePredicateHandlerMapping` (Spring Cloud Gateway MVC) имеет более высокий приоритет, чем `ResourceHandlerMapping`.

### 2.2. Критерий готовности

- [ ] `curl -I http://localhost:8080/projects/abc/runs` → `200`, `text/html` (fallback).
- [ ] `curl -I http://localhost:8080/api/repository/actuator/health` → не подменяется на `index.html`.

---

## Этап 3. Обновить `SecurityConfig`

Сейчас `anyRequest().authenticated()` — `index.html` и JS вернут `401`. Нужно разделить API и статику.

### 3.1. Правка `api-gateway/.../config/SecurityConfig.java`

```java
.authorizeHttpRequests(a -> a
        .requestMatchers(
                "/api/repository/auth/login",
                "/api/repository/auth/register",
                "/actuator/health",
                "/error").permitAll()
        .requestMatchers("/api/**").authenticated()
        .requestMatchers("/actuator/**").denyAll()   // или hasRole('ADMIN')
        .anyRequest().permitAll())                    // статика и SPA-роуты
```

> Порядок важен: конкретные правила — раньше общих.
> `JwtAuthFilter` менять **не нужно** — он уже корректно пропускает запросы без токена.

### 3.2. Критерий готовности

- [ ] `curl -I http://localhost:8080/` → `200` (статика без токена).
- [ ] `curl -I http://localhost:8080/api/repository/projects` → `401` без токена.
- [ ] Логин через UI → `200`, данные грузятся.

---

## Этап 4. Локальная проверка (без Docker)

- [ ] Собрать: `mvn -Pwith-frontend -pl api-gateway -am clean package`.
- [ ] Запустить инфраструктуру как обычно: `docker compose up -d` (Postgres + Kafka) + IDEA Compound (Eureka, Gateway, repo, exec).
- [ ] Открыть `http://localhost:8080` → UI грузится, логин работает.
- [ ] Проверить deep link: `http://localhost:8080/projects/:id/runs` → SPA-fallback.
- [ ] Проверить, что `localStorage['tms.auth']` привязан к origin `:8080` (после перехода с `:4200` нужен повторный логин — это ожидаемо).

---

## Этап 5. Docker-изоляция портов

### 5.1. Схема сети

```
Браузер ──:8080──► gateway ──lb──► repo-service (:8081)
                       │        └─► exec-service (:8082)
                       │              │        │
                       │              ▼        ▼
                       │          postgres   kafka
                       └── Eureka (:8761)
```

- **edge-сеть**: только `gateway` (единственная точка входа).
- **backend-сеть**: `gateway` + `eureka` + `repo` + `exec` + `postgres` + `kafka`.
- Наружу публикуется **только** `gateway:8080`.

### 5.2. Dockerfile для Java-сервисов

Для каждого из 4 сервисов (eureka, gateway, repo, exec) — multi-stage:

```dockerfile
#示例 (api-gateway)
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
COPY . .
RUN ./mvnw -q -DskipTests clean package   # или mvn, если wrapper нет

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/api-gateway/target/*.jar app.jar
ENTRYPOINT ["java","-jar","/app/app.jar"]
```

> Проверить, есть ли `mvnw`/`mvnw.cmd` в корне. Если нет — использовать системный Maven в образе или добавить wrapper.
> Для Gateway можно собрать образ уже **с** фронтендом: `mvn -Pwith-frontend package` на этапе build.

### 5.3. `docker-compose.full.yml` (новый файл, не трогает существующий `docker-compose.yml`)

```yaml
name: tms-full

networks:
  edge:
  backend:

services:
  postgres:
    image: postgres:18
    networks: [backend]
    environment:
      POSTGRES_DB: tms
      POSTGRES_USER: tms
      POSTGRES_PASSWORD: tms
    volumes:
      - pgdata:/var/lib/postgresql
      - ./docker/postgres/init.sql:/docker-entrypoint-initdb.d/01-init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U tms -d tms"]
      interval: 10s
      retries: 5

  kafka:
    image: apache/kafka:4.0.0
    networks: [backend]
    environment:
      # внутри сети — kafka:29092, наружу EXTERNAL не публикуем
      KAFKA_ADVERTISED_LISTENERS: "INTERNAL://kafka:29092"
      # ... остальные переменные как в docker-compose.yml
    healthcheck:
      test: ["CMD-SHELL", "/opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:9092 >/dev/null 2>&1"]

  eureka-server:
    build: ./eureka-server
    networks: [edge, backend]
    healthcheck:
      test: ["CMD-SHELL", "curl -f http://localhost:8761/actuator/health || exit 1"]

  test-repository-service:
    build: ./test-repository-service
    networks: [backend]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/tms
      SPRING_KAFKA_BOOTSTRAP_SERVERS: kafka:29092
      EUREKA_CLIENT_SERVICEURL_DEFAULTZONE: http://eureka-server:8761/eureka/
    depends_on:
      postgres: { condition: service_healthy }
      kafka: { condition: service_healthy }
      eureka-server: { condition: service_healthy }

  test-execution-service:
    build: ./test-execution-service
    networks: [backend]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/tms
      SPRING_KAFKA_BOOTSTRAP_SERVERS: kafka:29092
      EUREKA_CLIENT_SERVICEURL_DEFAULTZONE: http://eureka-server:8761/eureka/
    depends_on:
      postgres: { condition: service_healthy }
      kafka: { condition: service_healthy }
      eureka-server: { condition: service_healthy }

  api-gateway:
    build: ./api-gateway
    networks: [edge, backend]
    ports: ["8080:8080"]          # единственная опубликованная точка
    environment:
      EUREKA_CLIENT_SERVICEURL_DEFAULTZONE: http://eureka-server:8761/eureka/
    depends_on:
      eureka-server: { condition: service_healthy }

volumes:
  pgdata:
```

> `kafka-ui` и дашборд Eureka **не публикуются** — это админские UI, им место в отдельном отладочном compose (см. 5.5).

### 5.4. Env-override — ключевой момент

Внутри контейнера `localhost` — это сам контейнер. Поэтому для контейнеризированных сервисов обязательны:

| Переменная | Значение в контейнере |
|---|---|
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://postgres:5432/tms` |
| `SPRING_KAFKA_BOOTSTRAP_SERVERS` | `kafka:29092` |
| `EUREKA_CLIENT_SERVICEURL_DEFAULTZONE` | `http://eureka-server:8761/eureka/` |

> `application.yml` остаётся с `localhost` — для локальной разработки из IDEA. Env-переменные переопределяют их только в контейнерах.

### 5.5. Отладочный профиль (опционально)

Чтобы временно достучаться к сервису с хоста без правки основного compose:

```yaml
# docker-compose.debug.yml
services:
  test-repository-service:
    ports: ["127.0.0.1:8081:8081"]
  test-execution-service:
    ports: ["127.0.0.1:8082:8082"]
  kafka-ui:
    ports: ["127.0.0.1:8090:8080"]
```

```bash
docker compose -f docker-compose.full.yml -f docker-compose.debug.yml up
```

> Биндить на `127.0.0.1`, а не `0.0.0.0`, чтобы не открывать порт наружу.

### 5.6. Критерий готовности

- [ ] `docker compose -f docker-compose.full.yml up -d` → все сервисы healthy.
- [ ] `curl -I http://localhost:8080/` → `200` (UI из jar'а Gateway).
- [ ] `curl -I http://localhost:8080/api/repository/actuator/health` → `401` без токена.
- [ ] `curl http://localhost:8081/...` с хоста → `Connection refused` (порт изолирован).
- [ ] `docker compose -f docker-compose.full.yml exec test-repository-service curl -s http://localhost:8081/actuator/health` → работает внутри сети.

---

## Этап 6. Проверка изоляции и безопасности

- [ ] С хоста доступны **только** `:8080`. Все остальные порты — refused.
- [ ] `docker compose -f docker-compose.full.yml ps` — у `api-gateway` виден `0.0.0.0:8080->8080`, у остальных портов нет.
- [ ] Actuator: `/actuator/**` закрыт (кроме `health`), иначе `gateway`-эндпоинт светится наружу.
- [ ] JWT: прямой запрос к сервису **внутри сети** без токена всё равно пройдёт (сервисы сами JWT не проверяют). Это осознанное ограничение сетевой изоляции — зафиксировать в документации.

---

## Этап 7. Документация и чистка

- [ ] Обновить `koda.md` §7 (команды): добавить `mvn -Pwith-frontend ...` и `docker compose -f docker-compose.full.yml up`.
- [ ] Обновить `.gitignore`: убедиться, что `target/` покрывает `api-gateway/target/frontend` (Node) и `dist/`.
- [ ] Зафиксировать в плане/доке: переход с `:4200` на `:8080` сбрасывает `localStorage['tms.auth']` — нужен повторный логин.
- [ ] Решить судьбу старого `docker-compose.yml`: оставить для разработки (Postgres+Kafka на хосте) или мержить с `docker-compose.full.yml`.

---

## Риски и подводные камни

| Риск | Митигейшн |
|---|---|
| Пробелы в пути проекта (`Test Management System`) ломают `frontend-maven-plugin` | Проверить на первом запуске; при проблеме — относительный путь или вынос в путь без пробелов |
| `mvn clean` удаляет Node из `target/frontend` → повторная закачка | Вынести `installDirectory` за `target` или кэшировать в CI |
| `npm ci` каждый раз удаляет `node_modules` (~500 МБ) | Для локальной сборки — профиль `with-frontend-fast` с `npm install` |
| Версии Node/npm в pom расходятся с `.node-version`/`packageManager` | Держать синхронно, обновлять вместе |
| `copy-resources` не удаляет старые ассеты | Всегда `mvn clean` или удаление `static` перед копированием |
| Angular budget `maximumError: 1.2MB` упадёт при росте фронта | Следить за размером, при необходимости поднять budget |
| Eureka `prefer-ip-address: true` + Docker: IP контейнера может быть недостижим | Использовать общую сеть `backend`, регистрироваться по hostname |
| Actuator `/actuator/**` в `permitAll` + expose `gateway` → утечка наружу | Закрыть actuator или оставить только `health` |
| `localStorage` привязан к origin → повторный логин при смене порта | Задокументировать, это не баг |
| Сервисы внутри сети не проверяют JWT → прямой вызов без токена проходит | Принять как ограничение сетевой изоляции или добавить JWT-фильтр в сервисы |

---

## Итоговый чек-лист

- [ ] `api-gateway/pom.xml`: профиль `with-frontend` + `frontend-maven-plugin` + `maven-resources-plugin`.
- [ ] `SpaWebConfig`: SPA fallback, исключая `/api/**` и `/actuator/**`.
- [ ] `SecurityConfig`: статика `permitAll`, `/api/**` `authenticated`, actuator закрыт.
- [ ] Локально: `mvn -Pwith-frontend -pl api-gateway -am clean package` → `java -jar` → UI+API на `:8080`.
- [ ] Docker: `docker-compose.full.yml` с сетями `edge`/`backend`, `ports` только у gateway.
- [ ] Env-override для контейнеров (`SPRING_DATASOURCE_URL`, `SPRING_KAFKA_BOOTSTRAP_SERVERS`, `EUREKA_CLIENT_SERVICEURL_DEFAULTZONE`).
- [ ] Проверка: с хоста только `:8080`, остальные порты refused, внутри сети — работает.
- [ ] Документация обновлена (`koda.md`, `.gitignore`).

---

## Порядок выполнения (рекомендуемый)

1. **Этапы 1–4** (frontend-maven-plugin + SPA fallback + SecurityConfig + локальная проверка) — дают «UI+API на одном порту» без Docker. Можно закончить здесь и использовать.
2. **Этапы 5–6** (Docker-изоляция) — добавляют сетевую изоляцию поверх. Делать после того, как п.1 работает.
3. **Этап 7** — документация.

> Этапы 1–4 и 5–6 можно делать раздельно: первый даёт «один порт для пользователя», второй — «реально только один порт торчит наружу».