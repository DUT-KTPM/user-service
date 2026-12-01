// Application's target interface for the bcrypt Object Adapter.
export interface IPasswordHasher {
  hash(password: string): Promise<string>;
  matches(password: string, passwordHash: string): Promise<boolean>;
}
