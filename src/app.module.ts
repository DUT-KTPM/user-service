import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { readAuthConfig } from './infrastructure/config/auth.config';
import { createDatabaseOptions } from './infrastructure/config/database.config';
import { validateEnvironment } from './infrastructure/config/environment';
import { SERVICE_NAME } from './infrastructure/config/service.config';
import { UserOrmEntity } from './infrastructure/persistence/entities/user.orm-entity';
import { HealthController } from './presentation/controllers/health.controller';
import { UserModule } from './user.module';

@Module({})
export class AppModule {
  static async register(): Promise<DynamicModule> {
    const config = await ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnvironment,
    });
    const environment = validateEnvironment(process.env);
    const imports: DynamicModule[] = [config];

    // Preserve the standalone process-liveness mode. Business routes only
    // start when the service can load database and authentication settings.
    if (environment.DATABASE_ENABLED) {
      const auth = readAuthConfig(process.env);
      imports.push(
        TypeOrmModule.forRootAsync({
          inject: [ConfigService],
          useFactory: (settings: ConfigService) => ({
            ...createDatabaseOptions(settings.get<string>('DATABASE_URL')),
            entities: [UserOrmEntity],
            retryAttempts: 1,
            verboseRetryLog: false,
          }),
        }),
        UserModule.register(auth),
      );
    }

    return {
      module: AppModule,
      imports,
      controllers: [HealthController],
      providers: [{ provide: 'SERVICE_NAME', useValue: SERVICE_NAME }],
    };
  }
}
