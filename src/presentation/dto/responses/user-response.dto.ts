import { ApiProperty } from '@nestjs/swagger';
import type { UserProfile } from '../../../domain/entities/user';
import { AccountStatus } from '../../../domain/enums/account-status';
import { Role } from '../../../domain/enums/role';

class UserSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ maxLength: 50 })
  username!: string;

  @ApiProperty({ maxLength: 100 })
  fullName!: string;

  @ApiProperty({ enum: Role })
  role!: Role;
}

class UserResponseDto extends UserSummaryDto {
  @ApiProperty({ enum: AccountStatus })
  status!: AccountStatus;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

class LoginDataDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty({ enum: ['Bearer'] })
  tokenType!: 'Bearer';

  @ApiProperty({ enum: [1800] })
  expiresIn!: 1800;

  @ApiProperty({ type: UserSummaryDto })
  user!: UserSummaryDto;
}

export class LoginResponseDto {
  @ApiProperty({ type: LoginDataDto })
  data!: LoginDataDto;
}

export class UserEnvelopeDto {
  @ApiProperty({ type: UserResponseDto })
  data!: UserResponseDto;
}

class PaginationDto {
  @ApiProperty({ minimum: 1, maximum: 2147483647 })
  page!: number;

  @ApiProperty({ minimum: 1, maximum: 100 })
  limit!: number;

  @ApiProperty({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })
  total!: number;
}

export class UserPageDto {
  @ApiProperty({ type: UserResponseDto, isArray: true })
  data!: UserResponseDto[];

  @ApiProperty({ type: PaginationDto })
  meta!: PaginationDto;
}

export function toUserResponse(profile: UserProfile): UserResponseDto {
  const { id, username, fullName, role, status, createdAt, updatedAt } =
    profile;
  return {
    id,
    username,
    fullName,
    role,
    status,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}
