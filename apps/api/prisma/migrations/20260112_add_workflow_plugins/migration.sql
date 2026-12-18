-- CreateTable
CREATE TABLE "WorkflowPlugin" (
    "id" TEXT NOT NULL,
    "pluginId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowPlugin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkflowPlugin_tenantId_idx" ON "WorkflowPlugin"("tenantId");

-- CreateIndex
CREATE INDEX "WorkflowPlugin_pluginId_idx" ON "WorkflowPlugin"("pluginId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowPlugin_pluginId_tenantId_key" ON "WorkflowPlugin"("pluginId", "tenantId");

-- AddForeignKey
ALTER TABLE "WorkflowPlugin" ADD CONSTRAINT "WorkflowPlugin_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
