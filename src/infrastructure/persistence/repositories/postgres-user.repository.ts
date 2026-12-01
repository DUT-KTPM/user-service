import { QueryFailedError } from 'typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { ServiceError } from '../../../application/errors/service-error';
import type {
  User,
  UserAuthStatus,
  UserProfile,
  UserProfilePatch,
} from '../../../domain/entities/user';
import type { AccountStatus } from '../../../domain/enums/account-status';
import {
  DuplicateUsernameError,
  InvalidUserError,
} from '../../../domain/errors/user.errors';
import type {
  IUserRepository,
  UserListFilters,
  UserLoginCredentials,
} from '../../../domain/repositories/user.repository.interface';
import { UserListQueryBuilder } from '../queries/user-list-query.builder';
import { UserOrmEntity } from '../entities/user.orm-entity';
import { UserMapper } from '../mappers/user.mapper';

export class PostgresUserRepository implements IUserRepository {
  constructor(private readonly database: DataSource) {}

  async findById(id: string): Promise<User | null> {
    return this.execute(async () => {
      // TypeORM excludes passwordHash from the default profile selection.
      const row = await this.database
        .getRepository(UserOrmEntity)
        .findOneBy({ id });
      return row ? UserMapper.toDomain(row) : null;
    });
  }

  async findLoginCredentials(
    username: string,
  ): Promise<UserLoginCredentials | null> {
    return this.execute(async () => {
      // Login is the only read that explicitly selects the stored hash. Only
      // the account fields required for validation and the login response accompany it.
      const row = await this.database
        .getRepository(UserOrmEntity)
        .createQueryBuilder('account')
        .select([
          'account.id',
          'account.username',
          'account.fullName',
          'account.role',
          'account.status',
        ])
        .addSelect('account.passwordHash')
        .where('account.username = :username', { username })
        .getOne();
      return row ? UserMapper.toLoginCredentials(row) : null;
    });
  }

  async findAuthStatus(id: string): Promise<UserAuthStatus | null> {
    return this.execute(async () => {
      const row = await this.database.getRepository(UserOrmEntity).findOne({
        where: { id },
        select: { id: true, role: true, status: true },
      });
      return row && { id: row.id, role: row.role, status: row.status };
    });
  }

  async findAll(
    page: number,
    limit: number,
    filters: UserListFilters = {},
  ): Promise<{ users: UserProfile[]; total: number }> {
    return this.execute(() =>
      this.database.transaction('REPEATABLE READ', async (manager) => {
        const repository = manager.getRepository(UserOrmEntity);
        const { pageQuery, countQuery } = new UserListQueryBuilder(repository)
          .search(filters.search)
          .withRole(filters.role)
          .withStatus(filters.status)
          .build(page, limit);

        // Both queries use the same PostgreSQL snapshot. Keep the exact count
        // until its safe integer range has been checked.
        const rows = await pageQuery.getMany();
        const result = await countQuery.getRawOne<{ total: string }>();
        if (!result) throw new Error('User count was unavailable');
        const total = BigInt(result.total);
        if (total < 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) {
          throw new Error('User count exceeds the safe integer range');
        }
        return {
          users: rows.map((row) => UserMapper.toProfile(row)),
          total: Number(total),
        };
      }),
    );
  }

  async insert(user: User, passwordHash: string): Promise<UserProfile> {
    return this.execute(async () => {
      const data = UserMapper.toPersistence(user, passwordHash);
      await this.database.getRepository(UserOrmEntity).insert(data);
      return user.toProfile();
    });
  }

  async updateProfile(
    id: string,
    patch: UserProfilePatch & { passwordHash?: string },
  ): Promise<UserProfile | null> {
    return this.execute(() =>
      this.database.transaction(async (manager) => {
        // The SQL update only touches these requested profile columns and updated_at.
        await manager.getRepository(UserOrmEntity).update({ id }, patch);
        return this.readProfile(manager, id);
      }),
    );
  }

  async updateStatus(
    id: string,
    status: AccountStatus,
  ): Promise<UserProfile | null> {
    return this.execute(() =>
      this.database.transaction(async (manager) => {
        const repository = manager.getRepository(UserOrmEntity);
        // The predicate is atomic. A repeated assignment doesn't bump updated_at.
        await repository
          .createQueryBuilder()
          .update()
          .set({ status })
          .where('id = :id AND status <> :status', { id, status })
          .execute();
        return this.readProfile(manager, id);
      }),
    );
  }

  private async readProfile(
    manager: EntityManager,
    id: string,
  ): Promise<UserProfile | null> {
    const row = await manager.getRepository(UserOrmEntity).findOneBy({ id });
    return row && UserMapper.toProfile(row);
  }

  private async execute<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const cause: unknown =
        error instanceof QueryFailedError ? error.driverError : error;
      const details = cause as {
        code?: string;
        constraint?: string;
        message?: string;
      } | null;
      if (
        details?.code === '23505' &&
        details.constraint === 'users_username_key'
      ) {
        throw new DuplicateUsernameError();
      }
      if (
        details?.code === '23514' &&
        details.constraint === 'users_username_canonical'
      ) {
        throw new InvalidUserError('username violates canonical storage rules');
      }
      const code = details?.code ?? '';
      if (
        /^08/.test(code) ||
        /^(ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|57P0[123]|53300)$/.test(
          code,
        ) ||
        /^(Connection terminated|timeout exceeded when trying to connect|Client has encountered a connection error)/i.test(
          details?.message ?? '',
        )
      ) {
        throw new ServiceError('DEPENDENCY_UNAVAILABLE');
      }
      throw error;
    }
  }
}
