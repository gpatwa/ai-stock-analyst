import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { storage } from "../storage/storage.js";
import { chunkPageTexts } from "./chunk.js";
import { createEmbeddings } from "./embeddings.js";
import { extractPageTexts } from "./pdf.js";

export async function enqueueDocumentIndex(documentId: string) {
  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) return;

  const claimed = await prisma.document.updateMany({
    where: { id: documentId, indexStatus: { not: "indexing" } },
    data: {
      indexStatus: "indexing",
      indexError: null,
      indexStartedAt: new Date(),
      indexCompletedAt: null
    }
  });
  if (claimed.count === 0) return;

  void indexDocument(documentId);
}

async function indexDocument(documentId: string) {
  try {
    const document = await prisma.document.findUniqueOrThrow({ where: { id: documentId } });
    const buffer = await storage.getObjectBuffer(document.storageKey);
    const pages = await extractPageTexts(buffer, document.filename);
    const chunks = chunkPageTexts(pages);
    if (chunks.length === 0) throw new Error("No indexable text was found in this document");

    const embeddings = await createEmbeddings(chunks.map((chunk) => chunk.text));
    const indexedChunks = chunks.filter((_, index) => Boolean(embeddings[index]));
    if (indexedChunks.length === 0) throw new Error("No embeddings were returned for this document");

    await prisma.$transaction(async (tx) => {
      await tx.docChunk.deleteMany({ where: { documentId } });

      for (let index = 0; index < chunks.length; index += 1) {
        const chunk = chunks[index];
        const embedding = embeddings[index];
        if (!chunk || !embedding) continue;

        await tx.$executeRaw`
          INSERT INTO "DocChunk" ("id", "documentId", "pageStart", "pageEnd", "text", "embedding")
          VALUES (${crypto.randomUUID()}, ${documentId}, ${chunk.pageStart}, ${chunk.pageEnd}, ${chunk.text}, ${vectorLiteral(embedding)}::vector)
        `;
      }

      await tx.document.update({
        where: { id: documentId },
        data: {
          indexedAt: new Date(),
          indexStatus: "indexed",
          indexError: null,
          indexCompletedAt: new Date()
        }
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Document indexing failed";
    await prisma.document.update({
      where: { id: documentId },
      data: { indexStatus: "failed", indexError: message, indexCompletedAt: new Date() }
    }).catch(() => undefined);
  }
}

function vectorLiteral(vector: number[]) {
  return Prisma.raw(`'[${vector.join(",")}]'`);
}
