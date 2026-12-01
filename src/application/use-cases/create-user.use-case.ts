import { User } from '../../domain/entities/user';
import type { UserAuthStatus, UserProfile } from '../../domain/entities/user';
import { Role } from '../../domain/enums/role';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import type { IPasswordHasher } from '../ports/password-hasher.interface';
import { requireRole } from './require-role';

export interface CreateUserInput {
  username: string;
  fullName: string;
  role: Role;
  password: string;
}

export class CreateUserUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly passwords: IPasswordHasher,
    private readonly newId: () => string,
  ) {}

  async execute(
    actor: UserAuthStatus,
    input: CreateUserInput,
  ): Promise<UserProfile> {
    requireRole(actor, Role.MANAGER);
    const { password, ...profile } = input;
    const passwordHash = await this.passwords.hash(password);
    const user = User.create({ ...profile, id: this.newId() }, new Date());
    // PostgreSQL's unique constraint resolves simultaneous requests for a name.
    return this.users.insert(user, passwordHash);
  }
}
