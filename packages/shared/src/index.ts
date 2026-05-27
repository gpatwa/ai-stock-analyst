import { z } from "zod";

export const documentTypes = ["10-K", "10-Q", "PR", "slides", "transcript"] as const;
export const memoTypes = ["bull", "bear", "quarterly", "industry"] as const;

export const idSchema = z.string().min(1);
export const quarterSchema = z
  .string()
  .regex(/^20\d{2}Q[1-4]$/, "Quarter must look like 2026Q1");

export const companySchema = z.object({
  id: z.string(),
  ticker: z.string(),
  name: z.string(),
  industry: z.string(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional()
});

export const createCompanySchema = z.object({
  ticker: z.string().trim().min(1).max(12).transform((ticker) => ticker.toUpperCase()),
  name: z.string().trim().min(1).max(160),
  industry: z.string().trim().min(1).max(160)
});

export const updateCompanySchema = createCompanySchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "At least one field is required"
);

export const documentSchema = z.object({
  id: z.string(),
  companyId: z.string(),
  type: z.enum(documentTypes),
  filename: z.string(),
  storageKey: z.string(),
  uploadedAt: z.string(),
  indexedAt: z.string().nullable().optional(),
  chunkCount: z.number().int().nonnegative().optional()
});

export const memoClaimSchema = z.object({
  id: z.string().optional(),
  claim: z.string().min(1),
  quote: z.string().min(1),
  docName: z.string().min(1),
  page: z.number().int().positive(),
  interpretation: z.string().min(1)
});

export const memoKpiSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  value: z.string().min(1),
  unit: z.string().min(1),
  quarter: quarterSchema,
  sourceQuote: z.string().min(1),
  docName: z.string().min(1).optional(),
  page: z.number().int().positive()
});

export const guidanceItemSchema = z.object({
  id: z.string().optional(),
  quarter: quarterSchema,
  guidedQuote: z.string().min(1),
  actualQuote: z.string().min(1),
  delta: z.string().min(1),
  assessment: z.string().min(1)
});

export const analysisJsonSchema = z.object({
  title: z.string().min(1),
  summaryMarkdown: z.string().min(1),
  claims: z.array(memoClaimSchema).min(1),
  kpis: z.array(memoKpiSchema).default([]),
  guidance: z.array(guidanceItemSchema).default([])
});

export const memoSchema = z.object({
  id: z.string(),
  companyId: z.string(),
  type: z.enum(memoTypes),
  quarter: quarterSchema.nullable(),
  contentMarkdown: z.string(),
  createdAt: z.string(),
  promptVersion: z.string(),
  title: z.string().optional(),
  claims: z.array(memoClaimSchema).default([]),
  kpis: z.array(memoKpiSchema).default([]),
  guidance: z.array(guidanceItemSchema).default([])
});

export const registerSchema = z.object({
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(200)
});

export const loginSchema = registerSchema;

export const authResponseSchema = z.object({
  accessToken: z.string(),
  user: z.object({
    id: z.string(),
    email: z.string()
  })
});

export const runBullBearSchema = z.object({
  companyId: idSchema
});

export const runQuarterlySchema = z.object({
  companyId: idSchema,
  quarter: quarterSchema,
  documentId: idSchema.optional()
});

export const indexDocumentSchema = z.object({
  documentId: idSchema
});

export type Company = z.infer<typeof companySchema>;
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type DocumentRecord = z.infer<typeof documentSchema>;
export type Memo = z.infer<typeof memoSchema>;
export type AnalysisJson = z.infer<typeof analysisJsonSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type DocumentType = (typeof documentTypes)[number];
export type MemoType = (typeof memoTypes)[number];
