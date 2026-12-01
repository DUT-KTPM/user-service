import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createApplication } from '../../src/create-application';
import { User } from '../../src/domain/entities/user';
import { AccountStatus } from '../../src/domain/enums/account-status';
import { Role } from '../../src/domain/enums/role';
import { DuplicateUsernameError } from '../../src/domain/errors/user.errors';
import { createDatabaseOptions } from '../../src/infrastructure/config/database.config';
import { UserOrmEntity } from '../../src/infrastructure/persistence/entities/user.orm-entity';
import { CreateUsers1795881600000 } from '../../src/infrastructure/persistence/migrations/1795881600000-create-users';
import { PostgresUserRepository } from '../../src/infrastructure/persistence/repositories/postgres-user.repository';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcrypt-password-hasher';

const testUrl = process.env.USER_SERVICE_TEST_DATABASE_URL;
const describeWithDatabase = testUrl ? describe : describe.skip;

describeWithDatabase('User service on isolated PostgreSQL', () => {
  let database: DataSource;
  let users: PostgresUserRepository;

  async function createUser(
    username: string,
    role = Role.STAFF,
    passwordHash = 'test-hash',
    fullName = 'PostgreSQL test user',
  ) {
    const user = User.create(
      {
        id: randomUUID(),
        username,
        fullName,
        role,
      },
      new Date(),
    );
    return users.insert(user, passwordHash);
  }

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (
      !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.pathname !== '/neondb'
    ) {
      throw new Error(
        'PostgreSQL integration tests require a disposable loopback neondb',
      );
    }
    database = new DataSource({
      ...createDatabaseOptions(testUrl),
      entities: [UserOrmEntity],
      migrations: [CreateUsers1795881600000],
    });
    await database.initialize();
    await database.runMigrations();
    users = new PostgresUserRepository(database);
  });

  afterAll(async () => {
    if (database?.isInitialized) await database.destroy();
  });

  it('applies the users migration and leaves it recorded on replay', async () => {
    const migrations = await database.runMigrations();
    expect(migrations).toEqual([]);
    await expect(
      database.query(
        'INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, $3, $4, $5)',
        [randomUUID(), 'UPPERCASE', 'test-hash', 'Constraint test', 'STAFF'],
      ),
    ).rejects.toMatchObject({
      driverError: { code: '23514', constraint: 'users_username_canonical' },
    });
  });

  it('enforces atomic uniqueness across concurrent normalized inserts', async () => {
    const uniqueName = 'race-' + randomUUID();
    const results = await Promise.allSettled([
      createUser(uniqueName.toUpperCase()),
      createUser(' ' + uniqueName + ' '),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const failed = results.find((result) => result.status === 'rejected');
    expect(failed?.reason).toBeInstanceOf(DuplicateUsernameError);
    expect(await users.findLoginCredentials(uniqueName)).not.toBeNull();
  });

  it('persists distinct profile and status changes without overwriting either', async () => {
    const profile = await createUser('partial-' + randomUUID());
    await Promise.all([
      users.updateStatus(profile.id, AccountStatus.LOCKED),
      users.updateProfile(profile.id, { fullName: 'Tên mới' }),
    ]);
    const current = await users.findById(profile.id);
    expect(current?.toProfile()).toMatchObject({
      fullName: 'Tên mới',
      status: AccountStatus.LOCKED,
      id: profile.id,
    });
    expect(
      (await users.findLoginCredentials(profile.username))?.passwordHash,
    ).toBe('test-hash');
    const replay = await users.updateStatus(profile.id, AccountStatus.LOCKED);
    expect(replay?.updatedAt).toEqual(current?.toProfile().updatedAt);
  });

  it('selects password_hash for login only, not for profile or authorization reads', async () => {
    const user = await createUser('credentials-' + randomUUID());
    const queries = jest.spyOn(database.logger, 'logQuery');
    try {
      const profile = await users.findById(user.id);
      expect(profile?.toProfile()).toEqual(user);
      expect(await users.findAuthStatus(user.id)).toEqual({
        id: user.id,
        role: user.role,
        status: user.status,
      });
      expect(queries.mock.calls.map(([sql]) => sql)).toHaveLength(2);
      expect(
        queries.mock.calls.every(([sql]) => !sql.includes('password_hash')),
      ).toBe(true);

      queries.mockClear();
      const credentials = await users.findLoginCredentials(user.username);
      expect(credentials).toEqual({
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        status: user.status,
        passwordHash: 'test-hash',
      });
      expect(queries.mock.calls).toHaveLength(1);
      const [sql] = queries.mock.calls[0];
      expect(sql).toContain('password_hash');
      expect(sql).not.toContain('created_at');
      expect(sql).not.toContain('updated_at');
    } finally {
      queries.mockRestore();
    }
  });

  it('lists a deterministic page and returns a minimal current status projection', async () => {
    const profile = await createUser('projection-' + randomUUID());
    expect(await users.findAuthStatus(profile.id)).toEqual({
      id: profile.id,
      role: 'STAFF',
      status: 'ACTIVE',
    });
    const first = await users.findAll(1, 1);
    const repeated = await users.findAll(1, 1);
    expect(first).toEqual(repeated);
    expect(first.total).toBeGreaterThanOrEqual(1);
    expect(first.users).toHaveLength(1);
    expect(first.users[0]).not.toHaveProperty('passwordHash');
  });

  it('combines search, role and status before paginating and counting', async () => {
    const term = 'f-' + randomUUID();
    const byUsername = await createUser(term + '-staff');
    const byFullName = await createUser(
      'name-' + randomUUID(),
      Role.STAFF,
      'test-hash',
      'Nguyễn ' + term.toUpperCase(),
    );
    const manager = await createUser(term + '-manager', Role.MANAGER);
    const unrelated = await createUser('unrelated-' + randomUUID());
    await createUser(term + '-active');

    for (const user of [byUsername, byFullName, manager, unrelated]) {
      await users.updateStatus(user.id, AccountStatus.LOCKED);
    }

    const filters = {
      search: term.toUpperCase(),
      role: Role.STAFF,
      status: AccountStatus.LOCKED,
    };
    const combined = await users.findAll(1, 2, filters);
    expect(combined.total).toBe(2);
    expect(new Set(combined.users.map((user) => user.id))).toEqual(
      new Set([byUsername.id, byFullName.id]),
    );
    const second = await users.findAll(2, 1, filters);
    expect(second.users).toEqual([combined.users[1]]);
    expect(second.total).toBe(2);
    expect(await users.findAll(3, 1, filters)).toEqual({ users: [], total: 2 });
    expect(await users.findAll(1, 20, { search: term })).toMatchObject({
      total: 4,
    });
  });

  it('interprets search wildcards as literal characters in PostgreSQL', async () => {
    const tag = 'lit-' + randomUUID().slice(0, 12);
    const literal = await createUser(tag + '%_!');
    await createUser(tag + 'xxx!');
    const result = await users.findAll(1, 20, { search: tag + '%_!' });
    expect(result.total).toBe(1);
    expect(result.users.map((user) => user.id)).toEqual([literal.id]);
  });

  it('runs the actual AppModule on TLS PostgreSQL and blocks a locked user with the same JWT', async () => {
    let app: INestApplication | undefined;
    const password = 'local-integration-fixture';
    const manager = await createUser(
      'runtime-' + randomUUID(),
      Role.MANAGER,
      await new BcryptPasswordHasher().hash(password),
    );
    const original = {
      DATABASE_ENABLED: process.env.DATABASE_ENABLED,
      DATABASE_URL: process.env.DATABASE_URL,
    };
    try {
      process.env.DATABASE_ENABLED = 'true';
      process.env.DATABASE_URL = testUrl;
      app = await createApplication();
      await app.init();
      const server = app.getHttpServer() as Server;
      const loggedIn = await request(server)
        .post('/api/auth/login')
        .send({ username: manager.username, password })
        .expect(200);
      const token = (loggedIn.body as { data: { accessToken: string } }).data
        .accessToken;
      await request(server)
        .get('/api/users')
        .query({
          q: manager.username.toUpperCase(),
          role: 'MANAGER',
          status: 'ACTIVE',
        })
        .auth(token, { type: 'bearer' })
        .expect(200)
        .expect((response) => {
          expect(response.body).toMatchObject({
            data: [{ id: manager.id }],
            meta: { page: 1, limit: 20, total: 1 },
          });
        });
      const audit = jest
        .spyOn(console, 'info')
        .mockImplementation(() => undefined);
      try {
        await request(server)
          .patch('/api/users/' + manager.id + '/status')
          .auth(token, { type: 'bearer' })
          .send({ status: 'LOCKED' })
          .expect(200);
        expect(audit).toHaveBeenCalledTimes(1);
        const [line] = audit.mock.calls[0] as [string];
        expect(JSON.parse(line)).toEqual({
          event: 'user.account_status.set',
          actorId: manager.id,
          targetId: manager.id,
          status: 'LOCKED',
          occurredAt: expect.any(String),
        });
      } finally {
        audit.mockRestore();
      }
      const blocked = await request(server)
        .get('/api/users')
        .auth(token, { type: 'bearer' })
        .expect(403);
      expect(blocked.body).toMatchObject({ error: { code: 'ACCOUNT_LOCKED' } });
    } finally {
      await app?.close();
      for (const [field, value] of Object.entries(original)) {
        if (value === undefined) delete process.env[field];
        else process.env[field] = value;
      }
    }
  });
});
