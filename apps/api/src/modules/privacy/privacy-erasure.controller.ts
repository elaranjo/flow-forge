import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreatePrivacyErasureRequestDto } from './create-privacy-erasure-request.dto';
import { ClassifyPrivacyErasureSourceDto } from './classify-privacy-erasure-source.dto';
import { CreatePrivacyRetentionHoldDto } from './create-privacy-retention-hold.dto';
import { ReleasePrivacyRetentionHoldDto } from './release-privacy-retention-hold.dto';
import { RejectPrivacyErasureRequestDto } from './reject-privacy-erasure-request.dto';
import { PrivacyErasureRequester, PrivacyErasureService } from './privacy-erasure.service';

interface AuthenticatedPrivacyRequest extends Request {
  user: PrivacyErasureRequester;
}

@Controller('privacy/erasures')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class PrivacyErasureController {
  constructor(private readonly privacyErasureService: PrivacyErasureService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() input: CreatePrivacyErasureRequestDto, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.createRequest(request.user, input.scope, input.idempotencyKey);
  }

  @Get()
  listMine(@Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.listOwnRequests(request.user);
  }

  @Post(':protocol/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Param('protocol') protocol: string, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.approve(request.user, protocol);
  }

  @Post(':protocol/process')
  @HttpCode(HttpStatus.OK)
  process(@Param('protocol') protocol: string, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.processApproved(request.user, protocol);
  }

  @Post(':protocol/sources/:sourceKey/retention-hold')
  @HttpCode(HttpStatus.OK)
  addRetentionHold(@Param('protocol') protocol: string, @Param('sourceKey') sourceKey: string, @Body() body: CreatePrivacyRetentionHoldDto, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.addRetentionHold(request.user, protocol, sourceKey, body);
  }

  @Post(':protocol/sources/:sourceKey/retention-hold/release')
  @HttpCode(HttpStatus.OK)
  releaseRetentionHold(@Param('protocol') protocol: string, @Param('sourceKey') sourceKey: string, @Body() body: ReleasePrivacyRetentionHoldDto, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.releaseRetentionHold(request.user, protocol, sourceKey, body);
  }

  @Post(':protocol/sources/:sourceKey/classification')
  @HttpCode(HttpStatus.OK)
  classifySource(@Param('protocol') protocol: string, @Param('sourceKey') sourceKey: string, @Body() body: ClassifyPrivacyErasureSourceDto, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.classifySource(request.user, protocol, sourceKey, body);
  }

  @Post(':protocol/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('protocol') protocol: string, @Body() body: RejectPrivacyErasureRequestDto, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyErasureService.reject(request.user, protocol, body.reason);
  }
}
