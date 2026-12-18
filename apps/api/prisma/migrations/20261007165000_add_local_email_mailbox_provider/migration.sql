CREATE TYPE "EmailMailboxProvider" AS ENUM ('GOOGLE', 'MICROSOFT', 'LOCAL');

ALTER TABLE "EmailMailbox"
ALTER COLUMN "provider" TYPE "EmailMailboxProvider"
USING ("provider"::text::"EmailMailboxProvider");
