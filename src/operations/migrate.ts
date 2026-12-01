import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { createMigrationOptions } from '../infrastructure/config/database.config';
import { UserOrmEntity } from '../infrastructure/persistence/entities/user.orm-entity';
import { CreateUsers1795881600000 } from '../infrastructure/persistence/migrations/1795881600000-create-users';
import { loadLocalEnvironment } from './load-local-environment';

async function migrate(): Promise<void> {
  loadLocalEnvironment();
  const database = new DataSource({
    ...createMigrationOptions(process.env.DIRECT_DATABASE_URL),
    entities: [UserOrmEntity],
    migrations: [CreateUsers1795881600000],
  });
  await database.initialize();
  try {
    const applied = await database.runMigrations({ transaction: 'all' });
    console.log('User migrations applied:', applied.length);
  } finally {
    await database.destroy();
  }
}

void migrate().catch(() => {
  console.error(
    'User migration failed. Check the direct connection and migration history.',
  );
  process.exitCode = 1;
});
