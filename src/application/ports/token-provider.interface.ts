export interface ITokenProvider {
  issue(userId: string): { accessToken: string; expiresIn: 1800 };
  verify(token: string): string | null;
}
