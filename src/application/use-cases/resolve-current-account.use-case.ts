import type { UserAuthStatus } from '../../domain/entities/user';
import { AccountStatus } from '../../domain/enums/account-status';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { ServiceError } from '../errors/service-error';

export class ResolveCurrentAccountUseCase {
  constructor(private readonly users: IUserRepository) {}

  async execute(userId: string): Promise<UserAuthStatus> {
    const account = await this.users.findAuthStatus(userId);
    if (!account) throw new ServiceError('UNAUTHORIZED');
    if (account.status !== AccountStatus.ACTIVE) {
      throw new ServiceError('ACCOUNT_LOCKED');
    }
    return account;
  }
}
