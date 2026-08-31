import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { idSchema } from "@ai-stock-analyst/shared";
import { requireUser } from "../../auth/requireUser.js";
import { getOwnedMemo } from "../../auth/ownership.js";
import { prisma } from "../../db/prisma.js";
import { sendError } from "../../lib/http.js";
import { memoInclude, serializeMemo } from "./serialize.js";

const companyParamsSchema = z.object({ companyId: idSchema });
const memoParamsSchema = z.object({ memoId: idSchema });

export async function memoRoutes(app: FastifyInstance) {
  app.get("/api/companies/:companyId/memos", async (request, reply) => {
    try {
      const user = requireUser(request);
      const { companyId } = companyParamsSchema.parse(request.params);
      const memos = await prisma.memo.findMany({
        where: { companyId, company: { ownerId: user.id } },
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
      const { memoId } = memoParamsSchema.parse(request.params);
      await getOwnedMemo(request, memoId);
      const memo = await prisma.memo.findUniqueOrThrow({
        where: { id: memoId },
        include: memoInclude
      });
      return serializeMemo(memo);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/memos/:memoId/markdown", async (request, reply) => {
    try {
      const { memoId } = memoParamsSchema.parse(request.params);
      await getOwnedMemo(request, memoId);
      const memo = await prisma.memo.findUniqueOrThrow({
        where: { id: memoId },
        include: memoInclude
      });
      const serialized = serializeMemo(memo);
      const decision = serialized.decision
        ? `## Decision\n\n- Action: ${serialized.decision.action}\n- Horizon: ${serialized.decision.horizon}\n- Confidence: ${serialized.decision.confidence}/100\n- Thesis: ${serialized.decision.thesis}\n`
        : "";
      const claims = serialized.claims
        .map((claim) => `- ${claim.claim}\n  Quote: "${claim.quote}" (${claim.docName}, p. ${claim.page})\n  Read: ${claim.interpretation}`)
        .join("\n");
      const markdown = `${serialized.contentMarkdown}\n\n${decision}\n## Claims\n\n${claims}\n`;

      reply.header("content-type", "text/markdown; charset=utf-8");
      reply.header("content-disposition", `attachment; filename="${serialized.type}-${serialized.id}.md"`);
      return markdown;
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
