import { AccountStatus } from '../enums/account-status';
import { Role } from '../enums/role';
import { InvalidUserError } from '../errors/user.errors';
import { Username } from '../value-objects/username';

export interface UserProfile {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type UserAuthStatus = Pick<UserProfile, 'id' | 'role' | 'status'>;
export type UserProfilePatch = Partial<
  Pick<UserProfile, 'username' | 'fullName' | 'role'>
>;
export class User {
  private constructor(private readonly data: UserProfile) {}

  static create(
    input: Pick<UserProfile, 'id' | 'username' | 'fullName' | 'role'>,
    now: Date,
  ): User {
    const { id, username, fullName, role } = input;
    const user = new User({
      id,
      username,
      fullName,
      role,
      status: AccountStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
    });
    user.updateProfile(input);
    user.changeRole(input.role);
    return user;
  }

  // Rehydration preserves identity and status even for an existing locked user.
  static restore(profile: UserProfile): User {
    const { id, username, fullName, role, status, createdAt, updatedAt } =
      profile;
    return new User({
      id,
      username,
      fullName,
      role,
      status,
      createdAt,
      updatedAt,
    });
  }

  get status(): AccountStatus {
    return this.data.status;
  }

  updateProfile(patch: Pick<UserProfilePatch, 'username' | 'fullName'>): void {
    const username =
      patch.username === undefined ? undefined : Username.from(patch.username);
    if (
      patch.fullName !== undefined &&
      (patch.fullName.length === 0 ||
        [...patch.fullName].length > 100 ||
        patch.fullName.includes('\0'))
    ) {
      throw new InvalidUserError('fullName must contain 1 to 100 characters');
    }
    if (username !== undefined) this.data.username = username.value;
    if (patch.fullName !== undefined) this.data.fullName = patch.fullName;
  }

  changeRole(role: Role): void {
    if (!Object.values(Role).includes(role)) {
      throw new InvalidUserError('role is invalid');
    }
    this.data.role = role;
  }

  lock(): void {
    this.data.status = AccountStatus.LOCKED;
  }

  unlock(): void {
    this.data.status = AccountStatus.ACTIVE;
  }

  isActive(): boolean {
    return this.status === AccountStatus.ACTIVE;
  }

  toProfile(): UserProfile {
    const { id, username, fullName, role, status, createdAt, updatedAt } =
      this.data;
    return { id, username, fullName, role, status, createdAt, updatedAt };
  }
}
