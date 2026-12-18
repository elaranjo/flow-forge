-- AlterTable
ALTER TABLE "Tenant" ALTER COLUMN "language" SET DEFAULT 'pt-BR';

-- AlterTable
ALTER TABLE "TwilioWhatsAppConnection" ALTER COLUMN "accountSid" DROP NOT NULL,
ALTER COLUMN "authToken" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "image" TEXT,
ADD COLUMN     "language" TEXT DEFAULT 'pt-BR';
