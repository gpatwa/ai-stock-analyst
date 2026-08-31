import { analysisJsonSchema, type AnalysisJson, type MemoType } from "@ai-stock-analyst/shared";
import { env } from "../../config/env.js";
import { HttpError } from "../../lib/http.js";
import { getOpenAIClient } from "../../workers/embeddings.js";
import type { RetrievedChunk } from "./retrieval.js";

export const promptVersion = "quote-first-v2-analyst-decision";

export async function runQuoteFirstAnalysis(options: {
  type: MemoType;
  ticker: string;
  companyName: string;
  industry: string;
  quarter?: string;
  chunks: RetrievedChunk[];
}) {
  const userGoal = goalForType(options.type, options.quarter);
  const context = options.chunks
    .map((chunk, index) => {
      const page = chunk.pageStart === chunk.pageEnd ? `page ${chunk.pageStart}` : `pages ${chunk.pageStart}-${chunk.pageEnd}`;
      return `SOURCE ${index + 1}\nDocument: ${chunk.docName}\nLocation: ${page}\nText: ${chunk.text}`;
    })
    .join("\n\n");

  const response = await getOpenAIClient().chat.completions.create({
    model: env.OPENAI_ANALYSIS_MODEL,
    response_format: { type: "json_object" },
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content:
          "You are an institutional equity research analyst. Use only the provided source chunks. Quote-first means every analytical claim must be grounded in a direct source quote with document name and page. If evidence is weak, say so using the available quotes. Return strict JSON only."
      },
      {
        role: "user",
        content: [
          `Company: ${options.companyName} (${options.ticker})`,
          `Industry: ${options.industry}`,
          `Task: ${userGoal}`,
          "Return exactly this JSON object shape:",
          `{
  "title": "short memo title",
  "summaryMarkdown": "markdown summary using bullets where useful",
  "decision": {"action": "watchlist", "horizon": "quarters", "confidence": 50, "thesis": "...", "catalysts": [{"text": "...", "timing": "..."}], "falsifiers": [{"text": "...", "trigger": "..."}]},
  "claims": [{"claim": "...", "quote": "exact source quote", "docName": "...", "page": 1, "interpretation": "..."}],
  "kpis": [{"name": "...", "value": "...", "unit": "...", "quarter": "2026Q1", "sourceQuote": "exact quote", "docName": "...", "page": 1}],
  "guidance": [{"quarter": "2026Q1", "guidedQuote": "exact guidance quote", "actualQuote": "exact actual quote", "delta": "...", "assessment": "..."}]
}`,
          "Rules:",
          "- Do not invent document names, pages, quotes, KPI values, or guidance.",
          "- Action must be add, hold, trim, exit, hedge, watchlist, pass, wait_for_proof, or re_underwrite.",
          "- Without live price, estimates, and portfolio context, prefer watchlist, wait_for_proof, or re_underwrite over add or exit.",
          "- Catalysts and falsifiers must be concrete and tied to the supplied evidence; do not invent dates.",
          "- Every claim must include quote, docName, page, and interpretation.",
          "- KPI and guidance arrays may be empty when the sources do not support them.",
          "- Use quarter strings like 2026Q1.",
          "",
          "Sources:",
          context
        ].join("\n")
      }
    ]
  });

  const content = response.choices[0]?.message.content;
  if (!content) throw new HttpError(502, "OpenAI returned an empty analysis response");

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new HttpError(502, "OpenAI returned invalid JSON");
  }

  const analysis = analysisJsonSchema.parse(parsed);
  enforceQuoteFirst(analysis, options.chunks);
  return analysis;
}

function goalForType(type: MemoType, quarter?: string) {
  if (type === "bull") return "Build a quote-backed bull case with the strongest evidence and key risks to watch.";
  if (type === "bear") return "Build a quote-backed bear case with the strongest negative evidence and possible offsets.";
  if (type === "quarterly") {
    return `Analyze the ${quarter ?? "selected"} quarter using earnings or transcript evidence, including KPIs and guidance where supported.`;
  }
  return "Analyze industry positioning with quote-backed evidence.";
}

function enforceQuoteFirst(analysis: AnalysisJson, chunks: RetrievedChunk[]) {
  for (const claim of analysis.claims) {
    if (!claim.quote.trim() || !claim.docName.trim() || !claim.page) {
      throw new HttpError(502, "Quote-first validation failed: every claim needs quote, docName, and page");
    }

    if (!hasSourceQuote(claim.quote, claim.docName, claim.page, chunks)) {
      throw new HttpError(502, "Quote-first validation failed: claim quote does not match the cited source page");
    }
  }

  for (const kpi of analysis.kpis) {
    if (!hasSourceQuote(kpi.sourceQuote, kpi.docName, kpi.page, chunks)) {
      throw new HttpError(502, "Source validation failed: KPI quote does not match the cited source page");
    }
  }
}

function hasSourceQuote(quote: string, docName: string, page: number, chunks: RetrievedChunk[]) {
  const normalizedQuote = normalizeEvidence(quote);
  return chunks.some(
    (chunk) =>
      chunk.docName === docName &&
      page >= chunk.pageStart &&
      page <= chunk.pageEnd &&
      normalizeEvidence(chunk.text).includes(normalizedQuote)
  );
}

function normalizeEvidence(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}
