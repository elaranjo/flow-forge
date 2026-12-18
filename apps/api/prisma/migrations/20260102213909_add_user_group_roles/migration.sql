-- CreateTable
CREATE TABLE "UserGroupRole" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserGroupRole_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserGroupRole_groupId_idx" ON "UserGroupRole"("groupId");

-- CreateIndex
CREATE INDEX "UserGroupRole_roleId_idx" ON "UserGroupRole"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "UserGroupRole_groupId_roleId_key" ON "UserGroupRole"("groupId", "roleId");

-- AddForeignKey
ALTER TABLE "UserGroupRole" ADD CONSTRAINT "UserGroupRole_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "UserGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserGroupRole" ADD CONSTRAINT "UserGroupRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "CustomRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;
