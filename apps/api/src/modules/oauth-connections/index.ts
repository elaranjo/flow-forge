// Module
export { OAuthConnectionsModule } from './oauth-connections.module';

// Service
export { OAuthConnectionsService } from './oauth-connections.service';

// Router factory
export { createOAuthConnectionsRouter } from './oauth-connections.router';

// Controller
export { OAuthController } from './oauth.controller';

// DTOs
export {
  createAuthUrlSchema,
  handleCallbackSchema,
  revokeConnectionSchema,
  oauthConnectionPublicSchema,
} from './oauth-connections.dto';

export type {
  CreateAuthUrlInput,
  HandleCallbackInput,
  RevokeConnectionInput,
  OAuthConnectionPublic,
} from './oauth-connections.dto';
