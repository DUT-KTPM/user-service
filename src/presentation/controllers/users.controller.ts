import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { UserStatusChanger } from '../../application/ports/user-status-changer';
import { CreateUserUseCase } from '../../application/use-cases/create-user.use-case';
import { GetCurrentUserProfileUseCase } from '../../application/use-cases/get-current-user-profile.use-case';
import { ListUsersUseCase } from '../../application/use-cases/list-users.use-case';
import { UpdateUserUseCase } from '../../application/use-cases/update-user.use-case';
import type { UserAuthStatus } from '../../domain/entities/user';
import { CurrentActor } from '../decorators/current-actor.decorator';
import {
  ChangeUserStatusRequestDto,
  CreateUserRequestDto,
  ListUsersQueryDto,
  UpdateUserRequestDto,
} from '../dto/requests/user-request.dto';
import {
  UserEnvelopeDto,
  UserPageDto,
  toUserResponse,
} from '../dto/responses/user-response.dto';
import { BearerTokenGuard } from '../guards/bearer-token.guard';
import { CurrentAccountGuard } from '../guards/current-account.guard';
import { ManagerRoleGuard } from '../guards/manager-role.guard';

@ApiTags('Users')
@ApiBearerAuth()
@ApiExtraModels(UpdateUserRequestDto)
// Verify the token and live account before checking any route-specific role.
@UseGuards(BearerTokenGuard, CurrentAccountGuard)
@Controller('api/users')
export class UsersController {
  constructor(
    private readonly getCurrentUserProfile: GetCurrentUserProfileUseCase,
    private readonly listUsers: ListUsersUseCase,
    private readonly createUser: CreateUserUseCase,
    private readonly updateUser: UpdateUserUseCase,
    private readonly changeStatus: UserStatusChanger,
  ) {}

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    type: UserEnvelopeDto,
    headers: {
      'Cache-Control': { schema: { type: 'string', enum: ['no-store'] } },
    },
  })
  async getMe(@CurrentActor() actor: UserAuthStatus): Promise<UserEnvelopeDto> {
    return {
      data: toUserResponse(await this.getCurrentUserProfile.execute(actor.id)),
    };
  }

  @Get()
  @UseGuards(ManagerRoleGuard)
  @ApiOkResponse({ type: UserPageDto })
  async list(
    @CurrentActor() actor: UserAuthStatus,
    @Query() query: ListUsersQueryDto,
  ): Promise<UserPageDto> {
    const result = await this.listUsers.execute(
      actor,
      query.page,
      query.limit,
      {
        search: query.q,
        role: query.role,
        status: query.status,
      },
    );
    return { data: result.data.map(toUserResponse), meta: result.meta };
  }

  @Post()
  @UseGuards(ManagerRoleGuard)
  @ApiCreatedResponse({ type: UserEnvelopeDto })
  async create(
    @CurrentActor() actor: UserAuthStatus,
    @Body() body: CreateUserRequestDto,
  ): Promise<UserEnvelopeDto> {
    return { data: toUserResponse(await this.createUser.execute(actor, body)) };
  }

  @Patch(':id')
  @UseGuards(ManagerRoleGuard)
  @ApiOkResponse({ type: UserEnvelopeDto })
  @ApiBody({
    schema: {
      allOf: [{ $ref: getSchemaPath(UpdateUserRequestDto) }],
      minProperties: 1,
    },
  })
  async update(
    @CurrentActor() actor: UserAuthStatus,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserRequestDto,
  ): Promise<UserEnvelopeDto> {
    return {
      data: toUserResponse(await this.updateUser.execute(actor, id, body)),
    };
  }

  @Patch(':id/status')
  @UseGuards(ManagerRoleGuard)
  @ApiOkResponse({ type: UserEnvelopeDto })
  async updateStatus(
    @CurrentActor() actor: UserAuthStatus,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeUserStatusRequestDto,
  ): Promise<UserEnvelopeDto> {
    return {
      data: toUserResponse(
        await this.changeStatus.execute(actor, id, body.status),
      ),
    };
  }
}
