# CSMS User Service

NestJS service for employee accounts, authentication and current authorization state. The public contract is maintained in [infrastructure](../infrastructure/docs/api-doc/user_api.md), with a read-only [reference snapshot](docs/reference/SOURCE.md) for standalone checkouts.

## Install and verify

Use Node.js **24.21.0** and npm **11.19.0**. The repository installs independently.

```text
npm ci
npm run build
npm run lint
npm run format:check
npm test
```

Copy `.env.example` to an ignored `.env` for local work. With `DATABASE_ENABLED=false`, the app starts in technical mode with `GET /health`, `/docs` and `/docs-json`. Health is process liveness on port **3001**. Swagger reflects the routes available in the active mode.

## Start business mode

1. Provision the User service's Neon project and grant its runtime credential access to its own `neondb`. Set `DATABASE_URL` to the runtime endpoint and `DIRECT_DATABASE_URL` to the direct endpoint of the same project. The service verifies TLS certificates. Use a dedicated credential with migration privileges for the direct endpoint.
2. Build, then run `npm run migration:run` once from the repository root. TypeORM records applied migrations. The command is explicit and `synchronize` and `migrationsRun` remain false.
3. Provide the bootstrap process with `INITIAL_MANAGER_USERNAME`, `INITIAL_MANAGER_FULL_NAME` and `INITIAL_MANAGER_PASSWORD` using local protected configuration. After migration, run `npm run bootstrap:manager`. This one-off bootstrap creates the first Manager only when there are no accounts. Supply its password only to the bootstrap process and remove its settings after use.
4. Provision an RSA private PEM key of at least 2048 bits outside source control. Set `JWT_PRIVATE_KEY_FILE` to its path, and distribute only the matching public key to other backend services. For a container, mount the private key as a file readable by the service user.
5. Generate separate random credentials for `MENU_SERVICE_TOKEN`, `TABLE_SERVICE_TOKEN`, `ORDER_SERVICE_TOKEN` and `BILLING_SERVICE_TOKEN`. Use at least 32 printable ASCII characters without spaces or commas. Give each caller only its assigned credential.
6. Set `DATABASE_ENABLED=true` and run `npm run start:prod` or `npm run start:dev`. Use the public Gateway for frontend calls and the private backend network for the internal status API.

Keep real database URLs, credentials, keys and tokens out of Git and logs. The Dockerfile builds a non-root service image. It defaults to technical mode and expects runtime configuration to enable business mode. See [the test guide](test/README.md) for isolated PostgreSQL verification.

## HTTP operations

| Method and path | Caller | Success |
|---|---|---:|
| `POST /api/auth/login` | Public | 200 |
| `POST /api/auth/logout` | Active Manager or Staff | 204 |
| `GET /api/users/me` | Active Manager or Staff | 200 |
| `GET /api/users` | Active Manager | 200 |
| `POST /api/users` | Active Manager | 201 |
| `PATCH /api/users/{id}` | Active Manager | 200 |
| `PATCH /api/users/{id}/status` | Active Manager | 200 |
| `GET /internal/users/{id}/auth-status` | Authenticated menu, table, order or billing backend | 200 |

Public protected routes accept `Authorization: Bearer <access-token>`. They verify RS256 and then read the account's current role and status. The internal endpoint requires both `X-Service-Name` and `X-Service-Token`. A locked account is returned as `LOCKED` in the internal response so downstream services can reject the original request.

`GET /api/users?q=Linh&role=STAFF&status=LOCKED&page=1&limit=20` shows how to combine name search, role, status and pagination. Search is a literal, case-insensitive substring of username or fullName according to PostgreSQL collation. A `UserListQueryBuilder` in Infrastructure supplies the same filters to the page and exact count queries. Omitted filters return the unfiltered listing.

`GET /api/users/me` returns the authenticated account's profile, including status and timestamps. The verified token identifies the account.

User profiles and authorization lookups read only their own fields. Login uses a separate repository projection that explicitly selects the stored password hash together with its required account fields. When creating an account, the use case sends the new User and its bcrypt hash separately to persistence.

Usernames are trimmed and lowercased. The bcrypt adapter accepts at most 72 UTF-8 bytes. Creation with a longer input is rejected with `VALIDATION_ERROR`; login treats such a password as invalid credentials. Successful logout acknowledges client-side token cleanup with an empty 204 response. JWT validity is 30 minutes, subject to current account state.

## Account status audit

User Service writes one structured JSON event to stdout after accepting a lock or unlock request and reading back the resulting state. The GoF Decorator adds this behavior through the same `UserStatusChanger` contract used by the controller. Each event contains `event` (`user.account_status.set`), `actorId`, `targetId`, `status` and `occurredAt`. An accepted request setting the existing status also produces an event. The JSON event describes the request that was accepted and the returned state.

The runtime's log collector can retain these events. Audit delivery is best effort. If writing the event fails, the API preserves the result of the committed database operation.

## Code organization

- `src/domain` owns the User Entity, Username Value Object, enums and repository contract.
- `src/application` coordinates use cases and defines password, JWT and service-caller ports.
- `src/infrastructure` provides bcrypt and JWT Object Adapters, service credential verification, TypeORM mapper, repository and migration.
- `src/presentation` owns controllers, DTOs, the ordered authorization guards and the global error filter.
- `src/app.module.ts` and `src/user.module.ts` wire the layers. `src/operations` contains explicit one-off migration and bootstrap entry points.
