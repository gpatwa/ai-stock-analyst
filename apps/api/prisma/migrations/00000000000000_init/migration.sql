CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE "MemoType" AS ENUM ('bull', 'bear', 'quarterly', 'industry');

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RefreshToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Company" (
  "id" TEXT NOT NULL,
  "ticker" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Document" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "indexedAt" TIMESTAMP(3),
  CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DocChunk" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "pageStart" INTEGER NOT NULL,
  "pageEnd" INTEGER NOT NULL,
  "text" TEXT NOT NULL,
  "embedding" vector(1536) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocChunk_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Memo" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "type" "MemoType" NOT NULL,
  "quarter" TEXT,
  "title" TEXT,
  "contentMarkdown" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "promptVersion" TEXT NOT NULL,
  CONSTRAINT "Memo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Claim" (
  "id" TEXT NOT NULL,
  "memoId" TEXT NOT NULL,
  "claim" TEXT NOT NULL,
  "quote" TEXT NOT NULL,
  "docName" TEXT NOT NULL,
  "page" INTEGER NOT NULL,
  "interpretation" TEXT NOT NULL,
  CONSTRAINT "Claim_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Kpi" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "memoId" TEXT,
  "quarter" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "sourceDocId" TEXT,
  "sourceQuote" TEXT NOT NULL,
  "sourcePage" INTEGER NOT NULL,
  CONSTRAINT "Kpi_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GuidanceItem" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "memoId" TEXT,
  "quarter" TEXT NOT NULL,
  "guidedQuote" TEXT NOT NULL,
  "actualQuote" TEXT NOT NULL,
  "delta" TEXT NOT NULL,
  "assessment" TEXT NOT NULL,
  CONSTRAINT "GuidanceItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");
CREATE UNIQUE INDEX "Company_ticker_key" ON "Company"("ticker");
CREATE INDEX "Document_companyId_idx" ON "Document"("companyId");
CREATE INDEX "DocChunk_documentId_idx" ON "DocChunk"("documentId");
CREATE INDEX "DocChunk_embedding_idx" ON "DocChunk" USING ivfflat ("embedding" vector_cosine_ops) WITH (lists = 100);
CREATE INDEX "Memo_companyId_createdAt_idx" ON "Memo"("companyId", "createdAt");
CREATE INDEX "Claim_memoId_idx" ON "Claim"("memoId");
CREATE INDEX "Kpi_companyId_quarter_idx" ON "Kpi"("companyId", "quarter");
CREATE INDEX "GuidanceItem_companyId_quarter_idx" ON "GuidanceItem"("companyId", "quarter");

ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Document" ADD CONSTRAINT "Document_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocChunk" ADD CONSTRAINT "DocChunk_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Memo" ADD CONSTRAINT "Memo_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Claim" ADD CONSTRAINT "Claim_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Kpi" ADD CONSTRAINT "Kpi_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Kpi" ADD CONSTRAINT "Kpi_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Kpi" ADD CONSTRAINT "Kpi_sourceDocId_fkey" FOREIGN KEY ("sourceDocId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GuidanceItem" ADD CONSTRAINT "GuidanceItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GuidanceItem" ADD CONSTRAINT "GuidanceItem_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
