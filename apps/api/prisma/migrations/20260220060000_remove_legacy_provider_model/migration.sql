-- Remove legacy provider and model columns from Agent table
-- These have been replaced by modelType + modelSize (model abstraction layer)

-- First, ensure all existing agents have modelType and modelSize set
-- Map legacy provider/model to modelType/modelSize for any agents still using defaults
UPDATE "Agent"
SET "modelType" = CASE
    WHEN "provider" = 'OPENAI' AND "model" LIKE '%mini%' THEN 'CONDENSED'::"ModelType"
    WHEN "provider" = 'OPENAI' AND "model" IN ('o1', 'o1-mini', 'o3-mini') THEN 'REASONING'::"ModelType"
    ELSE 'GENERAL_PURPOSE'::"ModelType"
END
WHERE "modelType" = 'GENERAL_PURPOSE';

UPDATE "Agent"
SET "modelSize" = CASE
    WHEN "model" LIKE '%mini%' THEN 'S'::"ModelSize"
    WHEN "model" IN ('gpt-4o', 'gpt-4-turbo', 'claude-sonnet-4-5-20250929', 'claude-3-5-sonnet-20241022') THEN 'M'::"ModelSize"
    WHEN "model" IN ('claude-opus-4-20250514', 'o1') THEN 'L'::"ModelSize"
    WHEN "model" IN ('o3-mini') THEN 'XL'::"ModelSize"
    ELSE 'M'::"ModelSize"
END
WHERE "modelSize" = 'M';

-- Drop the legacy columns
ALTER TABLE "Agent" DROP COLUMN "provider";
ALTER TABLE "Agent" DROP COLUMN "model";

-- Drop the legacy enum type
DROP TYPE "AgentProvider";
