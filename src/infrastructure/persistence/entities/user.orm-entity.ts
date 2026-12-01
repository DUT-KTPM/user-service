import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { AccountStatus } from '../../../domain/enums/account-status';
import { Role } from '../../../domain/enums/role';

@Entity('users')
export class UserOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('varchar', { length: 50 })
  username!: string;

  @Column('varchar', { name: 'password_hash', length: 255, select: false })
  passwordHash!: string;

  @Column('varchar', { name: 'full_name', length: 100 })
  fullName!: string;

  @Column('varchar', { length: 20 })
  role!: Role;

  @Column('varchar', { length: 20, default: AccountStatus.ACTIVE })
  status!: AccountStatus;

  @Column('timestamptz', { name: 'created_at', default: () => 'now()' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}
