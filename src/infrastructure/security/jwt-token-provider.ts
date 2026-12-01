import type { KeyObject } from 'node:crypto';
import { JsonWebTokenError, sign, verify } from 'jsonwebtoken';
import type { ITokenProvider } from '../../application/ports/token-provider.interface';

const issuer = 'csms-user-service';
const audience = 'csms-api';
const expiresIn = 1800;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GoF Object Adapter: translate our token port to and from jsonwebtoken.
export class JwtTokenProvider implements ITokenProvider {
  constructor(
    private readonly privateKey: KeyObject,
    private readonly publicKey: KeyObject,
  ) {}

  issue(userId: string): { accessToken: string; expiresIn: 1800 } {
    const accessToken = sign({}, this.privateKey, {
      algorithm: 'RS256',
      issuer,
      audience,
      subject: userId,
      expiresIn,
    });
    return { accessToken, expiresIn };
  }

  verify(token: string): string | null {
    try {
      // Accept only the signing algorithm and claims agreed by the five services.
      const decoded = verify(token, this.publicKey, {
        algorithms: ['RS256'],
        issuer,
        audience,
        maxAge: expiresIn,
      });
      if (
        typeof decoded === 'string' ||
        typeof decoded.exp !== 'number' ||
        typeof decoded.iat !== 'number' ||
        !Number.isSafeInteger(decoded.exp) ||
        !Number.isSafeInteger(decoded.iat) ||
        decoded.iat > Math.floor(Date.now() / 1000) ||
        decoded.exp <= decoded.iat ||
        decoded.exp - decoded.iat > expiresIn ||
        typeof decoded.sub !== 'string' ||
        !uuidPattern.test(decoded.sub)
      ) {
        return null;
      }
      return decoded.sub;
    } catch (error) {
      if (error instanceof JsonWebTokenError) return null;
      throw error;
    }
  }
}
