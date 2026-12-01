import type { UserAuthStatus, UserProfile } from '../../domain/entities/user';
import { AccountStatus } from '../../domain/enums/account-status';
import { Role } from '../../domain/enums/role';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { ServiceError } from '../errors/service-error';
import type { UserStatusChanger } from '../ports/user-status-changer';
import { requireRole } from './require-role';

export class ChangeUserStatusUseCase implements UserStatusChanger {
  constructor(private readonly users: IUserRepository) {}

  async execute(
    actor: UserAuthStatus,
    targetId: string,
    status: AccountStatus,
  ): Promise<UserProfile> {
    requireRole(actor, Role.MANAGER);
    const target = await this.users.findById(targetId);
    if (!target) throw new ServiceError('USER_NOT_FOUND');

    switch (status) {
      case AccountStatus.LOCKED:
        target.lock();
        break;
      case AccountStatus.ACTIVE:
        target.unlock();
        break;
      default:
        throw new ServiceError('VALIDATION_ERROR');
    }

    const updated = await this.users.updateStatus(targetId, target.status);
    if (!updated) throw new ServiceError('USER_NOT_FOUND');
    return updated;
  }
}
