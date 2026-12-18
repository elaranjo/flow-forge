CREATE TABLE "LeadAssignmentPolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "cursor" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeadAssignmentPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeadAssignmentMember" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeadAssignmentMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LeadAssignmentPolicy_tenantId_key" ON "LeadAssignmentPolicy"("tenantId");
CREATE UNIQUE INDEX "LeadAssignmentMember_policyId_userId_key" ON "LeadAssignmentMember"("policyId", "userId");
CREATE UNIQUE INDEX "LeadAssignmentMember_policyId_position_key" ON "LeadAssignmentMember"("policyId", "position");
CREATE INDEX "LeadAssignmentMember_userId_idx" ON "LeadAssignmentMember"("userId");

ALTER TABLE "LeadAssignmentPolicy" ADD CONSTRAINT "LeadAssignmentPolicy_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadAssignmentMember" ADD CONSTRAINT "LeadAssignmentMember_policyId_fkey"
  FOREIGN KEY ("policyId") REFERENCES "LeadAssignmentPolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadAssignmentMember" ADD CONSTRAINT "LeadAssignmentMember_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
