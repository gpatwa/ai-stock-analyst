import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { documentSchema, documentTypes, idSchema } from "@ai-stock-analyst/shared";
import { getOwnedCompany, getOwnedDocument } from "../../auth/ownership.js";
import { prisma } from "../../db/prisma.js";
import { HttpError, sendError, toIsoDate } from "../../lib/http.js";
import { storage } from "../../storage/storage.js";
import { enqueueDocumentIndex } from "../../workers/index-document.js";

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
  indexStatus: string;
  indexError: string | null;
  indexStartedAt: Date | null;
  indexCompletedAt: Date | null;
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
    indexStatus: document.indexStatus,
    indexError: document.indexError,
    indexStartedAt: toIsoDate(document.indexStartedAt),
    indexCompletedAt: toIsoDate(document.indexCompletedAt),
    chunkCount: document._count?.chunks
  });
}

export async function documentRoutes(app: FastifyInstance) {
  app.get("/api/companies/:companyId/documents", async (request, reply) => {
    try {
      const { companyId } = uploadParamsSchema.parse(request.params);
      await getOwnedCompany(request, companyId);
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
      const { companyId } = uploadParamsSchema.parse(request.params);
      await getOwnedCompany(request, companyId);

      const file = await request.file();
      if (!file) throw new HttpError(400, "Multipart file is required");

      const type = documentTypeSchema.parse(readMultipartField(file.fields, "type"));
      const filename = safeFilename(file.filename);
      if (!isSupportedDocument(filename, file.mimetype)) {
        throw new HttpError(400, "Only PDF, plain-text, or Markdown documents are supported");
      }
      const body = await file.toBuffer();
      if (body.byteLength === 0) throw new HttpError(400, "Uploaded file is empty");

      const documentId = crypto.randomUUID();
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
      const { documentId } = documentParamsSchema.parse(request.params);
      await getOwnedDocument(request, documentId);
      await enqueueDocumentIndex(documentId);

      const queued = await prisma.document.findUniqueOrThrow({
        where: { id: documentId },
        include: { _count: { select: { chunks: true } } }
      });

      return reply.status(202).send(serializeDocument(queued));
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

function isSupportedDocument(filename: string, mimetype: string) {
  const extensionSupported = /\.(pdf|txt|md)$/i.test(filename);
  const mimeSupported = ["application/pdf", "text/plain", "text/markdown", "application/octet-stream"].includes(mimetype);
  return extensionSupported && mimeSupported;
}
