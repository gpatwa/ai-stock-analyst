import { memoSchema } from "@ai-stock-analyst/shared";
import { toIsoDate } from "../../lib/http.js";

export const memoInclude = {
  claims: true,
  kpis: { include: { sourceDoc: { select: { filename: true } } } },
  guidance: true
} as const;

export function serializeMemo(memo: {
  id: string;
  companyId: string;
  type: "bull" | "bear" | "quarterly" | "industry";
  quarter: string | null;
  title: string | null;
  contentMarkdown: string;
  createdAt: Date;
  promptVersion: string;
  action: string | null;
  horizon: string | null;
  confidence: number | null;
  thesis: string | null;
  catalysts: unknown;
  falsifiers: unknown;
  claims: Array<{
    id: string;
    claim: string;
    quote: string;
    docName: string;
    page: number;
    interpretation: string;
  }>;
  kpis: Array<{
    id: string;
    quarter: string;
    name: string;
    value: string;
    unit: string;
    sourceQuote: string;
    sourcePage: number;
    sourceDoc?: { filename: string } | null;
  }>;
  guidance: Array<{
    id: string;
    quarter: string;
    guidedQuote: string;
    actualQuote: string;
    delta: string;
    assessment: string;
  }>;
}) {
  return memoSchema.parse({
    id: memo.id,
    companyId: memo.companyId,
    type: memo.type,
    quarter: memo.quarter,
    title: memo.title ?? undefined,
    contentMarkdown: memo.contentMarkdown,
    createdAt: toIsoDate(memo.createdAt),
    promptVersion: memo.promptVersion,
    decision:
      memo.action && memo.horizon && memo.confidence !== null && memo.thesis
        ? {
            action: memo.action,
            horizon: memo.horizon,
            confidence: memo.confidence,
            thesis: memo.thesis,
            catalysts: Array.isArray(memo.catalysts) ? memo.catalysts : [],
            falsifiers: Array.isArray(memo.falsifiers) ? memo.falsifiers : []
          }
        : undefined,
    claims: memo.claims,
    kpis: memo.kpis.map((kpi) => ({
      id: kpi.id,
      quarter: kpi.quarter,
      name: kpi.name,
      value: kpi.value,
      unit: kpi.unit,
      sourceQuote: kpi.sourceQuote,
      docName: kpi.sourceDoc?.filename,
      page: kpi.sourcePage
    })),
    guidance: memo.guidance
  });
}
