import type { Role } from '../../domain/enums/role';

export interface LoginResult {
  accessToken: string;
  expiresIn: 1800;
  user: { id: string; username: string; fullName: string; role: Role };
}
