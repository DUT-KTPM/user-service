import type { Repository, SelectQueryBuilder } from 'typeorm';
import type { AccountStatus } from '../../../domain/enums/account-status';
import type { Role } from '../../../domain/enums/role';
import type { UserOrmEntity } from '../entities/user.orm-entity';

/**
 * Builds two queries from a single set of employee filters. Pagination
 * and sorting belong to the page query only, so total counts every match.
 */
export class UserListQueryBuilder {
  private readonly matches: SelectQueryBuilder<UserOrmEntity>;

  constructor(repository: Repository<UserOrmEntity>) {
    this.matches = repository.createQueryBuilder('account');
  }

  search(term?: string): this {
    if (term !== undefined) {
      // Treat LIKE wildcards and the escape character as literal search text.
      const literal = term.replace(/[!%_]/g, '!$&');
      this.matches.andWhere(
        "(account.username ILIKE :search ESCAPE '!' OR account.fullName ILIKE :search ESCAPE '!')",
        { search: `%${literal}%` },
      );
    }
    return this;
  }

  withRole(role?: Role): this {
    if (role !== undefined) {
      this.matches.andWhere('account.role = :role', { role });
    }
    return this;
  }

  withStatus(status?: AccountStatus): this {
    if (status !== undefined) {
      this.matches.andWhere('account.status = :status', { status });
    }
    return this;
  }

  build(page: number, limit: number) {
    // TypeORM query builders are mutable. Clone the shared filters before
    // adding the query-specific projection, ordering and page boundaries.
    return {
      pageQuery: this.matches
        .clone()
        .orderBy('account.createdAt', 'DESC')
        .addOrderBy('account.id', 'DESC')
        .skip((page - 1) * limit)
        .take(limit),
      countQuery: this.matches.clone().select('COUNT(*)::text', 'total'),
    };
  }
}
