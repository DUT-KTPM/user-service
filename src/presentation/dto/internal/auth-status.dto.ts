import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus } from '../../../domain/enums/account-status';
import { Role } from '../../../domain/enums/role';

class AuthStatusDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: Role })
  role!: Role;

  @ApiProperty({ enum: AccountStatus })
  status!: AccountStatus;
}

export class AuthStatusEnvelopeDto {
  @ApiProperty({ type: AuthStatusDto })
  data!: AuthStatusDto;
}
