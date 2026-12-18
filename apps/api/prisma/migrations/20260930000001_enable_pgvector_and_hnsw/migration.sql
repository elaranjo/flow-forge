-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Add embedding column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'KnowledgeChunk' AND column_name = 'embedding'
    ) THEN
        ALTER TABLE "KnowledgeChunk" ADD COLUMN "embedding" vector(1536);
    END IF;
END $$;

-- Create HNSW index for fast cosine distance search
CREATE INDEX IF NOT EXISTS "KnowledgeChunk_embedding_hnsw_idx"
ON "KnowledgeChunk" USING hnsw ("embedding" vector_cosine_ops);
