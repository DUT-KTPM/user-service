import type { UserProfile } from '../../domain/entities/user';
import { AccountStatus } from '../../domain/enums/account-status';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { ServiceError } from '../errors/service-error';

export class GetCurrentUserProfileUseCase {
  constructor(private readonly users: IUserRepository) {}

  async execute(actorId: string): Promise<UserProfile> {
    const user = await this.users.findById(actorId);
    if (!user) throw new ServiceError('UNAUTHORIZED');

    const profile = user.toProfile();
    if (profile.status !== AccountStatus.ACTIVE)
      throw new ServiceError('ACCOUNT_LOCKED');
    return profile;
  }
}
