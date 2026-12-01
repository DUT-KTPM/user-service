import { User } from '../../../domain/entities/user';
import type { UserProfile } from '../../../domain/entities/user';
import type { UserLoginCredentials } from '../../../domain/repositories/user.repository.interface';
import type { UserOrmEntity } from '../entities/user.orm-entity';

// Data Mapper keeps persistence fields and secrets out of consumer-facing projections.
export class UserMapper {
  static toProfile(row: UserOrmEntity): UserProfile {
    const { id, username, fullName, role, status, createdAt, updatedAt } = row;
    return { id, username, fullName, role, status, createdAt, updatedAt };
  }

  static toDomain(row: UserOrmEntity): User {
    return User.restore(this.toProfile(row));
  }

  static toLoginCredentials(row: UserOrmEntity): UserLoginCredentials {
    const { id, username, fullName, role, status, passwordHash } = row;
    return { id, username, fullName, role, status, passwordHash };
  }

  static toPersistence(
    user: User,
    passwordHash: string,
  ): UserProfile & { passwordHash: string } {
    return { ...user.toProfile(), passwordHash };
  }
}
