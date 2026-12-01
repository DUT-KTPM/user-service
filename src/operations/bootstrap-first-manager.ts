import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { User } from '../domain/entities/user';
import { Role } from '../domain/enums/role';
import { createDatabaseOptions } from '../infrastructure/config/database.config';
import { UserOrmEntity } from '../infrastructure/persistence/entities/user.orm-entity';
import { UserMapper } from '../infrastructure/persistence/mappers/user.mapper';
import { BcryptPasswordHasher } from '../infrastructure/security/bcrypt-password-hasher';
import { loadLocalEnvironment } from './load-local-environment';

async function bootstrapFirstManager(): Promise<void> {
  loadLocalEnvironment();
  const {
    DATABASE_URL,
    INITIAL_MANAGER_USERNAME: username,
    INITIAL_MANAGER_FULL_NAME: fullName,
    INITIAL_MANAGER_PASSWORD: password,
  } = process.env;
  if (!username || !fullName || !password) {
    throw new Error('Missing manager bootstrap settings');
  }

  const passwordHash = await new BcryptPasswordHasher().hash(password);
  const manager = User.create(
    {
      id: randomUUID(),
      username,
      fullName,
      role: Role.MANAGER,
    },
    new Date(),
  );
  const database = new DataSource({
    ...createDatabaseOptions(DATABASE_URL),
    entities: [UserOrmEntity],
  });

  await database.initialize();
  try {
    const created = await database.transaction(async (transaction) => {
      // Serialize competing bootstrap runs inside this database. Normal
      // account creation uses the public Manager-only use case after setup.
      await transaction.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
      const users = transaction.getRepository(UserOrmEntity);
      if (await users.exists()) return false;
      await users.insert(UserMapper.toPersistence(manager, passwordHash));
      return true;
    });
    console.log(
      created
        ? 'First Manager created.'
        : 'User accounts already exist. Bootstrap made no changes.',
    );
  } finally {
    await database.destroy();
  }
}

void bootstrapFirstManager().catch(() => {
  console.error(
    'Manager bootstrap failed. Check bootstrap settings, migration and database access.',
  );
  process.exitCode = 1;
});
