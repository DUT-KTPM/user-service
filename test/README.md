# User service tests

Use the same Node.js and npm versions as the application. `npm test` runs the Jest unit, integration and E2E projects. `npm run test:unit`, `npm run test:integration` and `npm run test:e2e` select one project.

- Unit tests exercise the Domain, auth configuration, bcrypt byte limit, token issuance and verification, and service-caller credentials.
- HTTP tests run NestJS with its real controller, guard, validation and error pipeline. The User API E2E suite replaces persistence with an in-memory test repository and uses test-only RSA keys and bcrypt.
- PostgreSQL tests run the real migration, TypeORM repository and the full application bootstrap with verified TLS. They exercise the unique-name race, concurrent profile and status updates, projections and a locked-account JWT check.

The PostgreSQL suite is opt-in. Set `USER_SERVICE_TEST_DATABASE_URL` only for a newly provisioned, disposable loopback PostgreSQL database named `neondb` with TLS. Provide `NODE_EXTRA_CA_CERTS` with the trusted local test CA when needed, plus the JWT key-file and four unique test tokens described in the root README. The suite applies migrations and creates test users. It rejects non-loopback database URLs. Use a disposable instance dedicated to the test run, separate from any other local or shared database.
