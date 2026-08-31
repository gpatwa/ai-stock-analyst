import type { FastifyRequest } from "fastify";
import { requireUser } from "./requireUser.js";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../lib/http.js";

export async function getOwnedCompany(request: FastifyRequest, companyId: string) {
  const user = requireUser(request);
  const company = await prisma.company.findFirst({
    where: { id: companyId, ownerId: user.id }
  });

  if (!company) throw new HttpError(404, "Company not found");
  return { user, company };
}

export async function getOwnedDocument(request: FastifyRequest, documentId: string) {
  const user = requireUser(request);
  const document = await prisma.document.findFirst({
    where: { id: documentId, company: { ownerId: user.id } }
  });

  if (!document) throw new HttpError(404, "Document not found");
  return { user, document };
}

export async function getOwnedMemo(request: FastifyRequest, memoId: string) {
  const user = requireUser(request);
  const memo = await prisma.memo.findFirst({
    where: { id: memoId, company: { ownerId: user.id } }
  });

  if (!memo) throw new HttpError(404, "Memo not found");
  return { user, memo };
}
