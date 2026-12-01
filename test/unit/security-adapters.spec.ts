import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decode, sign } from 'jsonwebtoken';
import { readAuthConfig } from '../../src/infrastructure/config/auth.config';
import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcrypt-password-hasher';
import { ConfiguredServiceCallerVerifier } from '../../src/infrastructure/security/configured-service-caller-verifier';
import { JwtTokenProvider } from '../../src/infrastructure/security/jwt-token-provider';

describe('security adapters', () => {
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const provider = new JwtTokenProvider(keys.privateKey, keys.publicKey);
  const subject = randomUUID();

  it('issues RS256 with the required audience, issuer and 1800 seconds of validity', () => {
    const { accessToken, expiresIn } = provider.issue(subject);
    const jwt = decode(accessToken, { complete: true });
    expect(jwt?.header.alg).toBe('RS256');
    expect(jwt?.payload).toMatchObject({
      sub: subject,
      iss: 'csms-user-service',
      aud: 'csms-api',
    });
    expect(expiresIn).toBe(1800);
    expect(provider.verify(accessToken)).toBe(subject);
  });

  it('rejects the wrong audience, missing expiry, expired tokens and invalid subject', () => {
    const base = {
      algorithm: 'RS256' as const,
      audience: 'csms-api',
      issuer: 'csms-user-service',
      subject,
    };
    expect(
      provider.verify(
        sign({}, keys.privateKey, {
          ...base,
          audience: 'other',
          expiresIn: 60,
        }),
      ),
    ).toBeNull();
    expect(provider.verify(sign({}, keys.privateKey, base))).toBeNull();
    expect(
      provider.verify(sign({}, keys.privateKey, { ...base, expiresIn: -1 })),
    ).toBeNull();
    expect(
      provider.verify(
        sign({}, keys.privateKey, {
          ...base,
          subject: 'not-a-uuid',
          expiresIn: 60,
        }),
      ),
    ).toBeNull();
    expect(
      provider.verify(sign({}, keys.privateKey, { ...base, expiresIn: 1801 })),
    ).toBeNull();
    expect(
      provider.verify(
        sign({}, keys.privateKey, { ...base, issuer: 'other', expiresIn: 60 }),
      ),
    ).toBeNull();
    const another = generateKeyPairSync('rsa', { modulusLength: 2048 });
    expect(
      provider.verify(sign({}, another.privateKey, { ...base, expiresIn: 60 })),
    ).toBeNull();
  });

  it('hashes and compares a valid password, rejecting inputs truncated by bcrypt', async () => {
    const passwords = new BcryptPasswordHasher();
    const password = 'é'.repeat(36);
    const hashed = await passwords.hash(password);
    expect(hashed).toMatch(/^\$2[ab]\$10\$/);
    expect(await passwords.matches(password, hashed)).toBe(true);
    expect(await passwords.matches(password + 'x', hashed)).toBe(false);
    await expect(passwords.hash(password + 'x')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('binds internal credentials to the allowed caller name', () => {
    const callers = new ConfiguredServiceCallerVerifier(
      new Map([
        ['menu', 'menu-test'],
        ['order', 'order-test'],
      ]),
    );
    expect(callers.verify('order', 'order-test')).toBe('authenticated');
    expect(callers.verify('menu', 'order-test')).toBe('invalid-token');
    expect(callers.verify('unknown', 'order-test')).toBe('unknown-caller');
  });

  it('loads a key file and rejects duplicate and ambiguous service credentials', () => {
    const filename = join(tmpdir(), 'csms-test-' + randomUUID() + '.pem');
    writeFileSync(
      filename,
      keys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    );
    try {
      const env = {
        JWT_PRIVATE_KEY_FILE: filename,
        MENU_SERVICE_TOKEN: 'm'.repeat(32),
        TABLE_SERVICE_TOKEN: 't'.repeat(32),
        ORDER_SERVICE_TOKEN: 'o'.repeat(32),
        BILLING_SERVICE_TOKEN: 'b'.repeat(32),
      };
      expect(readAuthConfig(env).publicKey.equals(keys.publicKey)).toBe(true);
      expect(() =>
        readAuthConfig({
          ...env,
          TABLE_SERVICE_TOKEN: env.ORDER_SERVICE_TOKEN,
        }),
      ).toThrow('distinct');
      expect(() =>
        readAuthConfig({
          ...env,
          TABLE_SERVICE_TOKEN: env.TABLE_SERVICE_TOKEN + ',',
        }),
      ).toThrow('TABLE_SERVICE_TOKEN');
    } finally {
      unlinkSync(filename);
    }
  });
});
