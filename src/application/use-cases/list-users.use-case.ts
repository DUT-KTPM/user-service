import type { UserAuthStatus } from '../../domain/entities/user';
import { Role } from '../../domain/enums/role';
import type {
  IUserRepository,
  UserListFilters,
} from '../../domain/repositories/user.repository.interface';
import { ServiceError } from '../errors/service-error';
import { requireRole } from './require-role';

export class ListUsersUseCase {
  constructor(private readonly users: IUserRepository) {}

  async execute(
    actor: UserAuthStatus,
    page: number,
    limit: number,
    filters: UserListFilters = {},
  ) {
    requireRole(actor, Role.MANAGER);
    const search = filters.search?.trim();
    if (
      search !== undefined &&
      (search.length === 0 || search.includes('\0'))
    ) {
      throw new ServiceError('VALIDATION_ERROR');
    }
    const result = await this.users.findAll(page, limit, {
      ...filters,
      search,
    });
    return {
      data: result.users,
      meta: { page, limit, total: result.total },
    };
  }
}
