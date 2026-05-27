import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";

export type RetrievedChunk = {
  id: string;
  documentId: string;
  docName: string;
  text: string;
  pageStart: number;
  pageEnd: number;
  score: number;
};

export async function retrieveChunks(options: {
  companyId: string;
  queryEmbedding: number[];
  topK: number;
  documentId?: string;
}) {
  const vector = Prisma.raw(`'[${options.queryEmbedding.join(",")}]'`);
  const rows = await prisma.$queryRaw<RetrievedChunk[]>`
    SELECT
      dc."id",
      dc."documentId",
      d."filename" AS "docName",
      dc."text",
      dc."pageStart",
      dc."pageEnd",
      1 - (dc."embedding" <=> ${vector}::vector) AS "score"
    FROM "DocChunk" dc
    JOIN "Document" d ON d."id" = dc."documentId"
    WHERE d."companyId" = ${options.companyId}
      AND (${options.documentId ?? null}::text IS NULL OR d."id" = ${options.documentId ?? null})
    ORDER BY dc."embedding" <=> ${vector}::vector
    LIMIT ${options.topK}
  `;

  return rows;
}
