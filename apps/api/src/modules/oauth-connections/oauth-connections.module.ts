import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { OAuthConnectionsService } from './oauth-connections.service';
import { createOAuthConnectionsRouter } from './oauth-connections.router';
import { OAuthController } from './oauth.controller';

@Module({
  imports: [PrismaModule],
  controllers: [OAuthController],
  providers: [
    OAuthConnectionsService,
    {
      provide: 'OAUTH_CONNECTIONS_ROUTER',
      useFactory: (oauthConnectionsService: OAuthConnectionsService) =>
        createOAuthConnectionsRouter(oauthConnectionsService),
      inject: [OAuthConnectionsService],
    },
  ],
  exports: [OAuthConnectionsService, 'OAUTH_CONNECTIONS_ROUTER'],
})
export class OAuthConnectionsModule {}
