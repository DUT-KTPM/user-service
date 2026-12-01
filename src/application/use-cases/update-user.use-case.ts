import type {
  UserAuthStatus,
  UserProfile,
  UserProfilePatch,
} from '../../domain/entities/user';
import { Role } from '../../domain/enums/role';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import type { IPasswordHasher } from '../ports/password-hasher.interface';
import { ServiceError } from '../errors/service-error';
import { requireRole } from './require-role';

export class UpdateUserUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly passwords: IPasswordHasher,
  ) {}

  async execute(
    actor: UserAuthStatus,
    targetId: string,
    patch: UserProfilePatch & { password?: string },
  ): Promise<UserProfile> {
    requireRole(actor, Role.MANAGER);
    if (
      patch.username === undefined &&
      patch.fullName === undefined &&
      patch.password === undefined &&
      patch.role === undefined
    ) {
      throw new ServiceError('VALIDATION_ERROR');
    }

    const target = await this.users.findById(targetId);
    if (!target) throw new ServiceError('USER_NOT_FOUND');
    target.updateProfile(patch);
    if (patch.role !== undefined) target.changeRole(patch.role);

    // Only persist fields requested by the caller. In particular, an older
    // profile snapshot must never overwrite a status changed concurrently.
    const profile = target.toProfile();
    const changes: UserProfilePatch & { passwordHash?: string } = {};
    if (patch.password !== undefined)
      changes.passwordHash = await this.passwords.hash(patch.password);
    if (patch.username !== undefined) changes.username = profile.username;
    if (patch.fullName !== undefined) changes.fullName = profile.fullName;
    if (patch.role !== undefined) changes.role = profile.role;

    const updated = await this.users.updateProfile(targetId, changes);
    if (!updated) throw new ServiceError('USER_NOT_FOUND');
    return updated;
  }
}
