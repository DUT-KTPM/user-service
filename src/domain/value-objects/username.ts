import { InvalidUserError } from '../errors/user.errors';

// The same canonical value is used for login, creation and updates.
export class Username {
  private constructor(readonly value: string) {}

  static from(input: string): Username {
    const normalized = input.trim().toLowerCase();
    if (
      normalized.length === 0 ||
      [...normalized].length > 50 ||
      normalized.includes('\0')
    ) {
      throw new InvalidUserError('username must contain 1 to 50 characters');
    }
    return new Username(normalized);
  }
}
