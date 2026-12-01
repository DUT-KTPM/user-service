import { generateKeyPairSync, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ServiceError } from '../../src/application/errors/service-error';
import { configureApplication } from '../../src/create-application';
import { User } from '../../src/domain/entities/user';
import type { UserProfilePatch } from '../../src/domain/entities/user';
import { AccountStatus } from '../../src/domain/enums/account-status';
import { Role } from '../../src/domain/enums/role';
import { DuplicateUsernameError } from '../../src/domain/errors/user.errors';
import type {
  IUserRepository,
  UserListFilters,
} from '../../src/domain/repositories/user.repository.interface';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcrypt-password-hasher';
import { USER_REPOSITORY, UserModule } from '../../src/user.module';

class TestUserRepository implements IUserRepository {
  private readonly users = new Map<string, User>();
  private readonly passwordHashes = new Map<string, string>();
  unavailable = false;
  authorizationLookups = 0;

  reset(): void {
    this.users.clear();
    this.passwordHashes.clear();
    this.unavailable = false;
    this.authorizationLookups = 0;
  }

  async findById(id: string) {
    return this.users.get(id) ?? null;
  }

  async findAuthStatus(id: string) {
    this.authorizationLookups += 1;
    if (this.unavailable) throw new ServiceError('DEPENDENCY_UNAVAILABLE');
    const profile = (await this.findById(id))?.toProfile();
    if (!profile) return null;
    return { id: profile.id, role: profile.role, status: profile.status };
  }

  async findLoginCredentials(username: string) {
    const profile = this.findByUsername(username)?.toProfile();
    if (!profile) return null;
    const { id, fullName, role, status } = profile;
    const passwordHash = this.passwordHashes.get(id);
    return passwordHash === undefined
      ? null
      : { id, username, fullName, role, status, passwordHash };
  }

  private findByUsername(username: string) {
    return (
      [...this.users.values()].find(
        (user) => user.toProfile().username === username,
      ) ?? null
    );
  }

  async findAll(page: number, limit: number, filters: UserListFilters = {}) {
    const search = filters.search?.toLowerCase();
    const matched = [...this.users.values()]
      .map((user) => user.toProfile())
      .filter(
        (user) =>
          (search === undefined ||
            user.username.toLowerCase().includes(search) ||
            user.fullName.toLowerCase().includes(search)) &&
          (filters.role === undefined || user.role === filters.role) &&
          (filters.status === undefined || user.status === filters.status),
      );
    const offset = (page - 1) * limit;
    return {
      users: matched.slice(offset, offset + limit),
      total: matched.length,
    };
  }

  async insert(user: User, passwordHash: string) {
    const profile = user.toProfile();
    if (this.findByUsername(profile.username))
      throw new DuplicateUsernameError();
    this.users.set(profile.id, user);
    this.passwordHashes.set(profile.id, passwordHash);
    return profile;
  }

  async updateProfile(
    id: string,
    patch: UserProfilePatch & { passwordHash?: string },
  ) {
    const user = await this.findById(id);
    if (!user) return null;
    const owner = patch.username ? this.findByUsername(patch.username) : null;
    if (owner && owner.toProfile().id !== id)
      throw new DuplicateUsernameError();
    user.updateProfile(patch);
    if (patch.passwordHash !== undefined)
      this.passwordHashes.set(id, patch.passwordHash);
    if (patch.role !== undefined) user.changeRole(patch.role);
    return user.toProfile();
  }

  async updateStatus(id: string, status: AccountStatus) {
    const user = await this.findById(id);
    if (!user) return null;
    if (status === AccountStatus.LOCKED) user.lock();
    else user.unlock();
    return user.toProfile();
  }
}

describe('User API over HTTP', () => {
  const managerId = '4af36df1-aa4b-44c2-ab8b-948a5fc6e24b';
  const staffId = 'f60cf779-cac7-4f0d-9fd1-7e3932a86fe0';
  const password = 'sample-Password-1';
  const callerToken = 'integration-service-test-credential';
  let app: INestApplication;
  let server: Server;
  let repository: TestUserRepository;
  let passwordHash: string;

  beforeAll(async () => {
    repository = new TestUserRepository();
    passwordHash = await new BcryptPasswordHasher().hash(password);
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const moduleRef = await Test.createTestingModule({
      imports: [
        UserModule.register({
          ...keys,
          callerTokens: new Map([['order', callerToken]]),
        }),
      ],
    })
      .overrideProvider(USER_REPOSITORY)
      .useValue(repository)
      .compile();
    app = moduleRef.createNestApplication();
    configureApplication(app);
    await app.init();
    server = app.getHttpServer() as Server;
  });

  beforeEach(async () => {
    repository.reset();
    await repository.insert(
      User.create(
        {
          id: managerId,
          username: 'manager',
          fullName: 'Manager',
          role: Role.MANAGER,
        },
        new Date(),
      ),
      passwordHash,
    );
    await repository.insert(
      User.create(
        {
          id: staffId,
          username: 'staff',
          fullName: 'Staff',
          role: Role.STAFF,
        },
        new Date(),
      ),
      passwordHash,
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  async function login(username: string): Promise<string> {
    const response = await request(server)
      .post('/api/auth/login')
      .send({ username, password })
      .expect(200);
    return (response.body as { data: { accessToken: string } }).data
      .accessToken;
  }

  function expectCode(code: string) {
    return (response: { body: unknown }) => {
      expect(response.body).toMatchObject({
        error: { code, message: expect.any(String), details: null },
      });
    };
  }

  it('logs in with a normalized name and renders the exact response fields', async () => {
    const response = await request(server)
      .post('/api/auth/login')
      .send({ username: ' STAFF ', password })
      .expect(200);
    expect(response.body).toEqual({
      data: {
        accessToken: expect.any(String),
        expiresIn: 1800,
        tokenType: 'Bearer',
        user: {
          id: staffId,
          username: 'staff',
          fullName: 'Staff',
          role: 'STAFF',
        },
      },
    });
  });

  it('distinguishes wrong credentials from a correctly authenticated locked account', async () => {
    await repository.updateStatus(staffId, AccountStatus.LOCKED);
    await request(server)
      .post('/api/auth/login')
      .send({ username: 'staff', password: 'wrong' })
      .expect(401)
      .expect(expectCode('INVALID_CREDENTIALS'));
    await request(server)
      .post('/api/auth/login')
      .send({ username: 'missing', password: 'wrong' })
      .expect(401)
      .expect(expectCode('INVALID_CREDENTIALS'));
    await request(server)
      .post('/api/auth/login')
      .send({ username: 'staff', password })
      .expect(403)
      .expect(expectCode('ACCOUNT_LOCKED'));
  });

  it.each([
    ['manager', managerId, 'Manager', Role.MANAGER],
    ['staff', staffId, 'Staff', Role.STAFF],
  ])(
    'returns only the authenticated %s profile',
    async (username, id, fullName, role) => {
      const token = await login(username);
      await request(server)
        .get('/api/users/me')
        .auth(token, { type: 'bearer' })
        .expect('Cache-Control', 'no-store')
        .expect(200)
        .expect((response) => {
          expect(response.body).toEqual({
            data: {
              id,
              username,
              fullName,
              role,
              status: AccountStatus.ACTIVE,
              createdAt: expect.any(String),
              updatedAt: expect.any(String),
            },
          });
        });
    },
  );

  it('rejects anonymous and newly locked accounts on the profile route', async () => {
    await request(server)
      .get('/api/users/me')
      .expect(401)
      .expect(expectCode('UNAUTHORIZED'));
    const staffToken = await login('staff');
    await repository.updateStatus(staffId, AccountStatus.LOCKED);
    await request(server)
      .get('/api/users/me')
      .auth(staffToken, { type: 'bearer' })
      .expect(403)
      .expect(expectCode('ACCOUNT_LOCKED'));
  });

  it('stops the NestJS guard chain at the first failed check', async () => {
    await request(server)
      .get('/api/users')
      .set('Authorization', 'Bearer malformed')
      .expect(401)
      .expect(expectCode('UNAUTHORIZED'));
    expect(repository.authorizationLookups).toBe(0);

    const staffToken = await login('staff');
    await request(server)
      .get('/api/users')
      .auth(staffToken, { type: 'bearer' })
      .expect(403)
      .expect(expectCode('FORBIDDEN'));
    expect(repository.authorizationLookups).toBe(1);

    await repository.updateStatus(staffId, AccountStatus.LOCKED);
    await request(server)
      .get('/api/users')
      .auth(staffToken, { type: 'bearer' })
      .expect(403)
      .expect(expectCode('ACCOUNT_LOCKED'));
    expect(repository.authorizationLookups).toBe(2);
  });

  it('returns paginated profiles without credential fields and validates query data', async () => {
    const token = await login('manager');
    const result = await request(server)
      .get('/api/users')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(result.body).toMatchObject({
      meta: { page: 1, limit: 20, total: 2 },
    });
    expect(JSON.stringify(result.body)).not.toContain('password');
    await request(server)
      .get('/api/users?page=2&limit=1')
      .auth(token, { type: 'bearer' })
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          meta: { page: 2, limit: 1, total: 2 },
        });
      });
    await request(server)
      .get('/api/users?page=1.5&limit=101')
      .auth(token, { type: 'bearer' })
      .expect(400)
      .expect((response) =>
        expect(response.body).toMatchObject({
          error: { code: 'VALIDATION_ERROR' },
        }),
      );
  });

  it('combines the public listing filters and keeps the filtered total on an empty page', async () => {
    const token = await login('manager');
    await repository.updateStatus(staffId, AccountStatus.LOCKED);
    const query = { q: ' STAFF ', role: 'STAFF', status: 'LOCKED', limit: 1 };

    await request(server)
      .get('/api/users')
      .query(query)
      .auth(token, { type: 'bearer' })
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          data: [{ id: staffId, role: 'STAFF', status: 'LOCKED' }],
          meta: { page: 1, limit: 1, total: 1 },
        });
      });
    await request(server)
      .get('/api/users')
      .query({ ...query, page: 2 })
      .auth(token, { type: 'bearer' })
      .expect(200, { data: [], meta: { page: 2, limit: 1, total: 1 } });
  });

  it('rejects invalid listing filter values', async () => {
    const token = await login('manager');
    for (const query of [
      { q: '' },
      { q: '   ' },
      { q: 'a'.repeat(101) },
      { q: 'text\0' },
      { q: ['first', 'second'] },
      { role: 'staff' },
      { status: 'DELETED' },
    ]) {
      await request(server)
        .get('/api/users')
        .query(query)
        .auth(token, { type: 'bearer' })
        .expect(400)
        .expect((response) => {
          expect(response.body).toMatchObject({
            error: { code: 'VALIDATION_ERROR' },
          });
        });
    }
  });

  it('creates an active user with a bcrypt credential and rejects duplicate names', async () => {
    const token = await login('manager');
    const credentials = {
      username: '  LINH ',
      fullName: 'Linh',
      password,
      role: 'STAFF',
    };
    const result = await request(server)
      .post('/api/users')
      .auth(token, { type: 'bearer' })
      .send(credentials)
      .expect(201);
    expect(result.body).toMatchObject({
      data: {
        username: 'linh',
        fullName: 'Linh',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });
    expect(JSON.stringify(result.body)).not.toContain('password');
    expect(
      (await repository.findLoginCredentials('linh'))?.passwordHash,
    ).toMatch(/^\$2[ab]\$/);
    await request(server)
      .post('/api/users')
      .auth(token, { type: 'bearer' })
      .send({ ...credentials, username: 'linh' })
      .expect(409)
      .expect(expectCode('USERNAME_ALREADY_EXISTS'));
  });

  it('changes just the password and preserves it across a profile edit', async () => {
    const token = await login('manager');
    const newPassword = 'changed-Password-2';
    for (const patch of [
      { password: newPassword },
      { fullName: 'Updated Staff' },
    ]) {
      await request(server)
        .patch('/api/users/' + staffId)
        .auth(token, { type: 'bearer' })
        .send(patch)
        .expect(200);
    }
    await request(server)
      .post('/api/auth/login')
      .send({ username: 'staff', password })
      .expect(401);
    await request(server)
      .post('/api/auth/login')
      .send({ username: 'staff', password: newPassword })
      .expect(200);
  });

  it('patches a profile and rejects empty, null, unknown or absent user input', async () => {
    const token = await login('manager');
    const path = '/api/users/' + staffId;
    await request(server)
      .patch(path)
      .auth(token, { type: 'bearer' })
      .send({ fullName: 'New Staff', role: 'MANAGER', username: ' NEW.STAFF ' })
      .expect(200)
      .expect((response) =>
        expect(response.body).toMatchObject({
          data: {
            id: staffId,
            fullName: 'New Staff',
            role: 'MANAGER',
            username: 'new.staff',
          },
        }),
      );
    for (const body of [
      {},
      { fullName: null },
      { status: 'LOCKED' },
      { role: 'ADMIN' },
    ]) {
      await request(server)
        .patch(path)
        .auth(token, { type: 'bearer' })
        .send(body)
        .expect(400)
        .expect((response) =>
          expect(response.body).toMatchObject({
            error: { code: 'VALIDATION_ERROR' },
          }),
        );
    }
    await request(server)
      .patch('/api/users/' + randomUUID())
      .auth(token, { type: 'bearer' })
      .send({ fullName: 'Missing' })
      .expect(404)
      .expect(expectCode('USER_NOT_FOUND'));
    await request(server)
      .patch('/api/users/not-a-uuid')
      .auth(token, { type: 'bearer' })
      .send({ fullName: 'Bad ID' })
      .expect(400);
  });

  it('rejects the same valid JWT after the account is locked, then accepts it after unlock', async () => {
    const staffToken = await login('staff');
    const managerToken = await login('manager');
    const route = '/api/users/' + staffId + '/status';
    await request(server)
      .patch(route)
      .auth(managerToken, { type: 'bearer' })
      .send({ status: 'LOCKED' })
      .expect(200);
    await request(server)
      .post('/api/auth/logout')
      .auth(staffToken, { type: 'bearer' })
      .expect(403)
      .expect(expectCode('ACCOUNT_LOCKED'));
    await request(server)
      .get('/internal/users/' + staffId + '/auth-status')
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', callerToken)
      .expect(200)
      .expect({ data: { id: staffId, role: 'STAFF', status: 'LOCKED' } });
    await request(server)
      .patch(route)
      .auth(managerToken, { type: 'bearer' })
      .send({ status: 'ACTIVE' })
      .expect(200);
    const logout = await request(server)
      .post('/api/auth/logout')
      .auth(staffToken, { type: 'bearer' })
      .expect(204);
    expect(logout.text).toBe('');
  });

  it('uses the current role even for a token issued before a role change', async () => {
    const token = await login('manager');
    await request(server)
      .patch('/api/users/' + managerId)
      .auth(token, { type: 'bearer' })
      .send({ role: 'STAFF' })
      .expect(200);
    await request(server)
      .get('/api/users')
      .auth(token, { type: 'bearer' })
      .expect(403)
      .expect(expectCode('FORBIDDEN'));
  });

  it('protects internal authorization status separately from public bearer authentication', async () => {
    const path = '/internal/users/' + staffId + '/auth-status';
    await request(server)
      .get(path)
      .auth(await login('manager'), { type: 'bearer' })
      .expect(401)
      .expect(expectCode('UNAUTHORIZED'));
    await request(server)
      .get(path)
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', 'wrong')
      .expect(401)
      .expect(expectCode('UNAUTHORIZED'));
    await request(server)
      .get(path)
      .set('X-Service-Name', 'frontend')
      .set('X-Service-Token', callerToken)
      .expect(403)
      .expect(expectCode('FORBIDDEN'));
    await request(server)
      .get('/internal/users/' + randomUUID() + '/auth-status')
      .set('X-Service-Name', 'order')
      .set('X-Service-Token', callerToken)
      .expect(404)
      .expect(expectCode('USER_NOT_FOUND'));
  });

  it('fails closed when current account data cannot be read', async () => {
    const token = await login('manager');
    repository.unavailable = true;
    await request(server)
      .get('/api/users')
      .auth(token, { type: 'bearer' })
      .expect(503)
      .expect(expectCode('DEPENDENCY_UNAVAILABLE'));
  });

  it('publishes only the implemented HTTP endpoints with both internal credential schemes', async () => {
    await request(server)
      .get('/docs-json')
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          paths: {
            '/api/users': { get: {}, post: {} },
            '/api/users/{id}': { patch: {} },
            '/api/users/{id}/status': { patch: {} },
            '/api/auth/login': { post: {} },
            '/api/auth/logout': { post: {} },
            '/internal/users/{id}/auth-status': {
              get: { security: [{ serviceName: [], serviceToken: [] }] },
            },
          },
        });
      });
  });
});
