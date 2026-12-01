import type {
  User,
  UserAuthStatus,
  UserProfile,
  UserProfilePatch,
} from '../entities/user';
import type { AccountStatus } from '../enums/account-status';
import type { Role } from '../enums/role';

export interface UserListFilters {
  search?: string;
  role?: Role;
  status?: AccountStatus;
}

export type UserLoginCredentials = Pick<
  UserProfile,
  'id' | 'username' | 'fullName' | 'role' | 'status'
> & { passwordHash: string };

export interface IUserRepository {
  findById(id: string): Promise<User | null>;
  findLoginCredentials(username: string): Promise<UserLoginCredentials | null>;
  findAuthStatus(id: string): Promise<UserAuthStatus | null>;
  findAll(
    page: number,
    limit: number,
    filters?: UserListFilters,
  ): Promise<{ users: UserProfile[]; total: number }>;
  insert(user: User, passwordHash: string): Promise<UserProfile>;
  updateProfile(
    id: string,
    patch: UserProfilePatch & { passwordHash?: string },
  ): Promise<UserProfile | null>;
  updateStatus(id: string, status: AccountStatus): Promise<UserProfile | null>;
}
