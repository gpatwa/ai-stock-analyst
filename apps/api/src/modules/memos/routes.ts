import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { idSchema } from "@ai-stock-analyst/shared";
import { requireUser } from "../../auth/requireUser.js";
import { prisma } from "../../db/prisma.js";
import { HttpError, sendError } from "../../lib/http.js";
import { memoInclude, serializeMemo } from "./serialize.js";

const companyParamsSchema = z.object({ companyId: idSchema });
const memoParamsSchema = z.object({ memoId: idSchema });

export async function memoRoutes(app: FastifyInstance) {
  app.get("/api/companies/:companyId/memos", async (request, reply) => {
    try {
      requireUser(request);
      const { companyId } = companyParamsSchema.parse(request.params);
      const memos = await prisma.memo.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        include: memoInclude
      });
      return memos.map(serializeMemo);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/memos/:memoId", async (request, reply) => {
    try {
      requireUser(request);
      const { memoId } = memoParamsSchema.parse(request.params);
      const memo = await prisma.memo.findUnique({
        where: { id: memoId },
        include: memoInclude
      });
      if (!memo) throw new HttpError(404, "Memo not found");
      return serializeMemo(memo);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/memos/:memoId/markdown", async (request, reply) => {
    try {
      requireUser(request);
      const { memoId } = memoParamsSchema.parse(request.params);
      const memo = await prisma.memo.findUnique({
        where: { id: memoId },
        include: memoInclude
      });
      if (!memo) throw new HttpError(404, "Memo not found");

      const serialized = serializeMemo(memo);
      const claims = serialized.claims
        .map((claim) => `- ${claim.claim}\n  Quote: "${claim.quote}" (${claim.docName}, p. ${claim.page})\n  Read: ${claim.interpretation}`)
        .join("\n");
      const markdown = `${serialized.contentMarkdown}\n\n## Claims\n\n${claims}\n`;

      reply.header("content-type", "text/markdown; charset=utf-8");
      reply.header("content-disposition", `attachment; filename="${serialized.type}-${serialized.id}.md"`);
      return markdown;
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
