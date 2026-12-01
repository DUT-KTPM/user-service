import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsers1795881600000 implements MigrationInterface {
  name = 'CreateUsers1795881600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Explicitly named constraints let the repository map only relevant DB errors.
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        username varchar(50) NOT NULL
          CONSTRAINT users_username_key UNIQUE
          CONSTRAINT users_username_canonical CHECK (username = lower(btrim(username)) AND username <> ''),
        password_hash varchar(255) NOT NULL,
        full_name varchar(100) NOT NULL,
        role varchar(20) NOT NULL CHECK (role IN ('MANAGER', 'STAFF')),
        status varchar(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE users');
  }
}
