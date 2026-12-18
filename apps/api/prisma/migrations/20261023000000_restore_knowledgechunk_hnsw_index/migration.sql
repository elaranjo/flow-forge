-- Prisma's generated start_app migration drops this custom pgvector index.
-- The schema uses an Unsupported vector column, so keep the HNSW index in SQL.
CREATE INDEX IF NOT EXISTS "KnowledgeChunk_embedding_hnsw_idx"
ON "KnowledgeChunk" USING hnsw ("embedding" vector_cosine_ops);
