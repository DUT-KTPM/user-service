import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { GetAuthStatusUseCase } from '../../application/use-cases/get-auth-status.use-case';
import { AuthStatusEnvelopeDto } from '../dto/internal/auth-status.dto';
import { ServiceCallerGuard } from '../guards/service-caller.guard';

@ApiTags('Internal Users')
@ApiSecurity({ serviceName: [], serviceToken: [] })
@UseGuards(ServiceCallerGuard)
@Controller('internal/users')
export class InternalUsersController {
  constructor(private readonly getAuthStatus: GetAuthStatusUseCase) {}

  @Get(':id/auth-status')
  @ApiOkResponse({ type: AuthStatusEnvelopeDto })
  async status(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AuthStatusEnvelopeDto> {
    const { role, status, id: userId } = await this.getAuthStatus.execute(id);
    return { data: { id: userId, role, status } };
  }
}
