import { ServiceError } from '../errors/service-error';
import type { ITokenProvider } from '../ports/token-provider.interface';

export class VerifyAccessTokenUseCase {
  constructor(private readonly tokens: ITokenProvider) {}

  execute(token: string): string {
    const userId = this.tokens.verify(token);
    if (!userId) throw new ServiceError('UNAUTHORIZED');
    return userId;
  }
}
