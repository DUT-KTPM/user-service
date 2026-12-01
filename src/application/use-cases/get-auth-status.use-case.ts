import type { UserAuthStatus } from '../../domain/entities/user';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { ServiceError } from '../errors/service-error';

export class GetAuthStatusUseCase {
  constructor(private readonly users: IUserRepository) {}

  async execute(id: string): Promise<UserAuthStatus> {
    const account = await this.users.findAuthStatus(id);
    if (!account) throw new ServiceError('USER_NOT_FOUND');
    // Internal callers receive current status, including LOCKED, as data.
    return account;
  }
}
