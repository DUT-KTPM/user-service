import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { LogoutUseCase } from '../../application/use-cases/logout.use-case';
import type { UserAuthStatus } from '../../domain/entities/user';
import { CurrentActor } from '../decorators/current-actor.decorator';
import { LoginRequestDto } from '../dto/requests/user-request.dto';
import { LoginResponseDto } from '../dto/responses/user-response.dto';
import { BearerTokenGuard } from '../guards/bearer-token.guard';
import { CurrentAccountGuard } from '../guards/current-account.guard';

@ApiTags('Auth')
@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly loginUser: LoginUseCase,
    private readonly logoutUser: LogoutUseCase,
  ) {}

  @Post('login')
  @HttpCode(200)
  @ApiOkResponse({ type: LoginResponseDto })
  async login(@Body() body: LoginRequestDto): Promise<LoginResponseDto> {
    const result = await this.loginUser.execute(body);
    return { data: { ...result, tokenType: 'Bearer' } };
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiNoContentResponse()
  @UseGuards(BearerTokenGuard, CurrentAccountGuard)
  logout(@CurrentActor() actor: UserAuthStatus): void {
    this.logoutUser.execute(actor);
  }
}
