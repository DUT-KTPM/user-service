import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountStatus } from '../../../domain/enums/account-status';
import { Role } from '../../../domain/enums/role';

export class LoginRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 50 })
  @IsString()
  @Length(1, 50)
  username!: string;

  @ApiProperty({ minLength: 1, format: 'password' })
  @IsString()
  @MinLength(1)
  password!: string;
}

export class CreateUserRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 50 })
  @IsString()
  @Length(1, 50)
  username!: string;

  @ApiProperty({
    minLength: 8,
    format: 'password',
    description: 'bcrypt accepts up to 72 UTF-8 bytes',
  })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @Length(1, 100)
  fullName!: string;

  @ApiProperty({ enum: Role })
  @IsEnum(Role)
  role!: Role;
}

export class UpdateUserRequestDto {
  @ApiPropertyOptional({ minLength: 8, format: 'password', writeOnly: true })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MinLength(8)
  password?: string;

  // Missing PATCH fields are allowed. An explicitly supplied null is invalid.
  @ApiPropertyOptional({ minLength: 1, maxLength: 50 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 50)
  username?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 100)
  fullName?: string;

  @ApiPropertyOptional({ enum: Role })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(Role)
  role?: Role;
}

export class ChangeUserStatusRequestDto {
  @ApiProperty({ enum: AccountStatus })
  @IsEnum(AccountStatus)
  status!: AccountStatus;
}

function parseInteger(value: unknown): unknown {
  return typeof value === 'string' && /^\d+$/.test(value)
    ? Number(value)
    : value;
}

export class ListUsersQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 2147483647,
    default: 1,
  })
  @Transform(({ value }: { value: unknown }) => parseInteger(value))
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page = 1;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @Transform(({ value }: { value: unknown }) => parseInteger(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 100,
    pattern: '\\S',
    description:
      'Literal substring of username or fullName (case-insensitive).',
    example: 'Linh',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 100)
  @Matches(/\S/u)
  q?: string;

  @ApiPropertyOptional({ enum: Role })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ enum: AccountStatus })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(AccountStatus)
  status?: AccountStatus;
}
