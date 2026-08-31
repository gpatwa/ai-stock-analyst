import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { memoTypes, runBullBearSchema, runQuarterlySchema, type AnalysisJson, type MemoType } from "@ai-stock-analyst/shared";
import { getOwnedCompany } from "../../auth/ownership.js";
import { prisma } from "../../db/prisma.js";
import { HttpError, sendError } from "../../lib/http.js";
import { createEmbedding } from "../../workers/embeddings.js";
import { runQuoteFirstAnalysis, promptVersion } from "./analysis.js";
import { retrieveChunks } from "./retrieval.js";
import { memoInclude, serializeMemo } from "../memos/serialize.js";

const runTypeSchema = z.enum(memoTypes).refine((value) => value === "bull" || value === "bear");

export async function runRoutes(app: FastifyInstance) {
  app.post("/api/run/quarterly", async (request, reply) => {
    try {
      const body = runQuarterlySchema.parse(request.body);
      const { user } = await getOwnedCompany(request, body.companyId);
      const memo = await runAndPersist({
        type: "quarterly",
        companyId: body.companyId,
        quarter: body.quarter,
        documentId: body.documentId,
        userId: user.id
      });
      return serializeMemo(memo);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/run/:type", async (request, reply) => {
    try {
      const params = z.object({ type: runTypeSchema }).parse(request.params);
      const body = runBullBearSchema.parse(request.body);
      const { user } = await getOwnedCompany(request, body.companyId);
      const memo = await runAndPersist({
        type: params.type,
        companyId: body.companyId,
        userId: user.id
      });
      return serializeMemo(memo);
    } catch (error) {
      return sendError(reply, error);
    }
  });

}

async function runAndPersist(options: {
  type: MemoType;
  companyId: string;
  userId: string;
  quarter?: string;
  documentId?: string;
}) {
  const company = await prisma.company.findFirst({ where: { id: options.companyId, ownerId: options.userId } });
  if (!company) throw new HttpError(404, "Company not found");

  const documentId =
    options.type === "quarterly" ? options.documentId ?? (await findNewestEarningsDocument(options.companyId))?.id : undefined;

  const query = queryForRun(options.type, company.ticker, options.quarter);
  const queryEmbedding = await createEmbedding(query);
  if (!queryEmbedding) throw new HttpError(502, "OpenAI did not return a query embedding");
  const chunks = await retrieveChunks({
    companyId: options.companyId,
    documentId,
    queryEmbedding,
    topK: options.type === "quarterly" ? 20 : 16
  });

  if (chunks.length === 0) {
    throw new HttpError(400, "No indexed chunks were found for this run");
  }

  const analysis = await runQuoteFirstAnalysis({
    type: options.type,
    ticker: company.ticker,
    companyName: company.name,
    industry: company.industry,
    quarter: options.quarter,
    chunks
  });

  return persistAnalysis({
    companyId: company.id,
    type: options.type,
    quarter: options.quarter ?? null,
    analysis
  });
}

async function findNewestEarningsDocument(companyId: string) {
  return prisma.document.findFirst({
    where: {
      companyId,
      type: { in: ["transcript", "PR"] },
      indexedAt: { not: null }
    },
    orderBy: { uploadedAt: "desc" }
  });
}

function queryForRun(type: MemoType, ticker: string, quarter?: string) {
  if (type === "bull") return `${ticker} bull case revenue growth margin expansion product demand competitive advantage risks`;
  if (type === "bear") return `${ticker} bear case demand weakness margin pressure competition risks valuation slowdown`;
  if (type === "quarterly") return `${ticker} ${quarter ?? ""} quarterly earnings revenue EPS margin guidance management commentary`;
  return `${ticker} industry competitive positioning market share demand supply chain`;
}

async function persistAnalysis(options: {
  companyId: string;
  type: MemoType;
  quarter: string | null;
  analysis: AnalysisJson;
}) {
  const documents = await prisma.document.findMany({
    where: { companyId: options.companyId },
    select: { id: true, filename: true }
  });
  const docIdByName = new Map(documents.map((document) => [document.filename, document.id]));

  return prisma.memo.create({
    data: {
      companyId: options.companyId,
      type: options.type,
      quarter: options.quarter,
      title: options.analysis.title,
      contentMarkdown: `# ${options.analysis.title}\n\n${options.analysis.summaryMarkdown}`,
      promptVersion,
      action: options.analysis.decision.action,
      horizon: options.analysis.decision.horizon,
      confidence: options.analysis.decision.confidence,
      thesis: options.analysis.decision.thesis,
      catalysts: options.analysis.decision.catalysts,
      falsifiers: options.analysis.decision.falsifiers,
      claims: {
        create: options.analysis.claims.map((claim) => ({
          claim: claim.claim,
          quote: claim.quote,
          docName: claim.docName,
          page: claim.page,
          interpretation: claim.interpretation
        }))
      },
      kpis: {
        create: options.analysis.kpis.map((kpi) => ({
          companyId: options.companyId,
          quarter: kpi.quarter,
          name: kpi.name,
          value: kpi.value,
          unit: kpi.unit,
          sourceDocId: docIdByName.get(kpi.docName),
          sourceQuote: kpi.sourceQuote,
          sourcePage: kpi.page
        }))
      },
      guidance: {
        create: options.analysis.guidance.map((item) => ({
          companyId: options.companyId,
          quarter: item.quarter,
          guidedQuote: item.guidedQuote,
          actualQuote: item.actualQuote,
          delta: item.delta,
          assessment: item.assessment
        }))
      }
    },
    include: memoInclude
  });
}
