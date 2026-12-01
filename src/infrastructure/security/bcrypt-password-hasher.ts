import { compare, hash, truncates } from 'bcryptjs';
import { ServiceError } from '../../application/errors/service-error';
import type { IPasswordHasher } from '../../application/ports/password-hasher.interface';

// GoF Object Adapter: expose the Application port and delegate to bcryptjs.
export class BcryptPasswordHasher implements IPasswordHasher {
  async hash(password: string): Promise<string> {
    if ([...password].length < 8 || truncates(password)) {
      throw new ServiceError('VALIDATION_ERROR');
    }
    return hash(password, 10);
  }

  async matches(password: string, passwordHash: string): Promise<boolean> {
    // bcrypt ignores bytes beyond 72. Reject them so a longer input cannot
    // authenticate using only its matching prefix.
    if (truncates(password)) return false;
    return compare(password, passwordHash);
  }
}
