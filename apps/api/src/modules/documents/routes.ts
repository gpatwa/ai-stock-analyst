import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { documentSchema, documentTypes, idSchema } from "@ai-stock-analyst/shared";
import { requireUser } from "../../auth/requireUser.js";
import { prisma } from "../../db/prisma.js";
import { HttpError, sendError, toIsoDate } from "../../lib/http.js";
import { storage } from "../../storage/storage.js";
import { chunkPageTexts } from "../../workers/chunk.js";
import { createEmbeddings } from "../../workers/embeddings.js";
import { extractPageTexts } from "../../workers/pdf.js";

const documentTypeSchema = z.enum(documentTypes);
const uploadParamsSchema = z.object({ companyId: idSchema });
const documentParamsSchema = z.object({ documentId: idSchema });

function serializeDocument(document: {
  id: string;
  companyId: string;
  type: string;
  filename: string;
  storageKey: string;
  uploadedAt: Date;
  indexedAt: Date | null;
  _count?: { chunks: number };
}) {
  return documentSchema.parse({
    id: document.id,
    companyId: document.companyId,
    type: document.type,
    filename: document.filename,
    storageKey: document.storageKey,
    uploadedAt: toIsoDate(document.uploadedAt),
    indexedAt: toIsoDate(document.indexedAt),
    chunkCount: document._count?.chunks
  });
}

export async function documentRoutes(app: FastifyInstance) {
  app.get("/api/companies/:companyId/documents", async (request, reply) => {
    try {
      requireUser(request);
      const { companyId } = uploadParamsSchema.parse(request.params);
      const documents = await prisma.document.findMany({
        where: { companyId },
        orderBy: { uploadedAt: "desc" },
        include: { _count: { select: { chunks: true } } }
      });

      return documents.map(serializeDocument);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/companies/:companyId/documents", async (request, reply) => {
    try {
      requireUser(request);
      const { companyId } = uploadParamsSchema.parse(request.params);
      const company = await prisma.company.findUnique({ where: { id: companyId } });
      if (!company) throw new HttpError(404, "Company not found");

      const file = await request.file();
      if (!file) throw new HttpError(400, "Multipart file is required");

      const type = documentTypeSchema.parse(readMultipartField(file.fields, "type"));
      const body = await file.toBuffer();
      if (body.byteLength === 0) throw new HttpError(400, "Uploaded file is empty");

      const documentId = crypto.randomUUID();
      const filename = safeFilename(file.filename);
      const storageKey = `${companyId}/${documentId}/${filename}`;
      await storage.putObject(storageKey, body, file.mimetype);

      const document = await prisma.document.create({
        data: {
          id: documentId,
          companyId,
          type,
          filename,
          storageKey
        },
        include: { _count: { select: { chunks: true } } }
      });

      return reply.status(201).send(serializeDocument(document));
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/documents/:documentId/index", async (request, reply) => {
    try {
      requireUser(request);
      const { documentId } = documentParamsSchema.parse(request.params);
      const document = await prisma.document.findUnique({ where: { id: documentId } });
      if (!document) throw new HttpError(404, "Document not found");

      const buffer = await storage.getObjectBuffer(document.storageKey);
      const pages = await extractPageTexts(buffer, document.filename);
      const chunks = chunkPageTexts(pages);
      if (chunks.length === 0) throw new HttpError(400, "No indexable text was found in this document");

      const embeddings = await createEmbeddings(chunks.map((chunk) => chunk.text));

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
          data: { indexedAt: new Date() }
        });
      });

      const indexed = await prisma.document.findUniqueOrThrow({
        where: { id: documentId },
        include: { _count: { select: { chunks: true } } }
      });

      return serializeDocument(indexed);
    } catch (error) {
      return sendError(reply, error);
    }
  });
}

function readMultipartField(fields: Record<string, unknown>, name: string) {
  const field = fields[name];
  const first = Array.isArray(field) ? field[0] : field;
  if (first && typeof first === "object" && "value" in first) {
    return String((first as { value: unknown }).value);
  }
  return undefined;
}

function safeFilename(filename: string) {
  const cleaned = filename.replace(/[/\\?%*:|"<>]/g, "-").trim();
  return cleaned || "document";
}

function vectorLiteral(vector: number[]) {
  return Prisma.raw(`'[${vector.join(",")}]'`);
}
