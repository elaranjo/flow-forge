import {
  Body,
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Query,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CustomerSupportCaseStatus } from '@prisma/client';
import { CreateSupportCaseDto } from './dto/create-support-case.dto';
import { CreateSupportMessageDto } from './dto/create-support-message.dto';
import { UpdateSupportCaseDto } from './dto/update-support-case.dto';
import { SupportService } from './support.service';

interface AuthenticatedSupportRequest extends Request {
  user: { id: string; tenantId: string; email: string; name: string | null; role: string };
}

@Controller('support')
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('cases')
  @HttpCode(HttpStatus.CREATED)
  createPublicCase(@Body() input: CreateSupportCaseDto, @Req() request: Request) {
    return this.supportService.createPublic(input, request.ip || request.socket.remoteAddress || 'unknown');
  }

  @Post('cases/authenticated')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  createAuthenticatedCase(@Body() input: CreateSupportCaseDto, @Req() request: AuthenticatedSupportRequest) {
    return this.supportService.createAuthenticated(input, request.user);
  }

  @Get('cases/mine')
  @UseGuards(JwtAuthGuard)
  listMine(@Req() request: AuthenticatedSupportRequest) {
    return this.supportService.listMine(request.user);
  }

  @Post('cases/:protocol/reopen')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  reopenMine(
    @Param('protocol') protocol: string,
    @Body() input: CreateSupportMessageDto,
    @Req() request: AuthenticatedSupportRequest,
  ) {
    return this.supportService.reopenMine(protocol, request.user, input.body);
  }

  @Get('internal/cases')
  @UseGuards(JwtAuthGuard)
  listQueue(@Req() request: AuthenticatedSupportRequest, @Query('status') status?: string) {
    this.assertSupportOperator(request);
    if (status && !Object.values(CustomerSupportCaseStatus).includes(status as CustomerSupportCaseStatus)) {
      throw new BadRequestException('Status de solicitação inválido.');
    }
    return this.supportService.listQueue(status as CustomerSupportCaseStatus | undefined);
  }

  @Get('internal/operators')
  @UseGuards(JwtAuthGuard)
  listAssignableOperators(@Req() request: AuthenticatedSupportRequest) {
    this.assertSupportOperator(request);
    return this.supportService.listAssignableOperators();
  }

  @Patch('internal/cases/:protocol')
  @UseGuards(JwtAuthGuard)
  updateQueueCase(
    @Param('protocol') protocol: string,
    @Body() input: UpdateSupportCaseDto,
    @Req() request: AuthenticatedSupportRequest,
  ) {
    this.assertSupportOperator(request);
    return this.supportService.updateQueueCase(protocol, request.user, input);
  }

  @Post('internal/cases/:protocol/messages')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  replyToCase(
    @Param('protocol') protocol: string,
    @Body() input: CreateSupportMessageDto,
    @Req() request: AuthenticatedSupportRequest,
  ) {
    this.assertSupportOperator(request);
    return this.supportService.addOperatorReply(protocol, request.user, input.body);
  }

  @Post('internal/cases/:protocol/notifications/retry')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  retryNotifications(@Param('protocol') protocol: string, @Req() request: AuthenticatedSupportRequest) {
    this.assertSupportOperator(request);
    return this.supportService.retryNotifications(protocol, request.user);
  }

  private assertSupportOperator(request: AuthenticatedSupportRequest): void {
    if (request.user.role !== 'ROOT') {
      throw new ForbiddenException('Acesso restrito à equipe de suporte.');
    }
  }
}
