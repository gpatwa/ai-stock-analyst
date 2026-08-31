import type { FastifyInstance } from "fastify";
import { companySchema, createCompanySchema, idSchema, updateCompanySchema } from "@ai-stock-analyst/shared";
import { prisma } from "../../db/prisma.js";
import { HttpError, sendError, toIsoDate } from "../../lib/http.js";
import { requireUser } from "../../auth/requireUser.js";

function serializeCompany(company: {
  id: string;
  ticker: string;
  name: string;
  industry: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return companySchema.parse({
    ...company,
    createdAt: toIsoDate(company.createdAt),
    updatedAt: toIsoDate(company.updatedAt)
  });
}

export async function companyRoutes(app: FastifyInstance) {
  app.get("/api/companies", async (request, reply) => {
    try {
      const user = requireUser(request);
      const companies = await prisma.company.findMany({
        where: { ownerId: user.id },
        orderBy: { ticker: "asc" }
      });
      return companies.map(serializeCompany);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/companies", async (request, reply) => {
    try {
      const user = requireUser(request);
      const body = createCompanySchema.parse(request.body);
      const company = await prisma.company.create({
        data: { ...body, ownerId: user.id }
      });
      return reply.status(201).send(serializeCompany(company));
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/companies/:companyId", async (request, reply) => {
    try {
      const user = requireUser(request);
      const params = zParams(request.params);
      const company = await prisma.company.findUnique({
        where: { id: params.companyId, ownerId: user.id }
      });
      if (!company) throw new HttpError(404, "Company not found");
      return serializeCompany(company);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put("/api/companies/:companyId", async (request, reply) => {
    try {
      const user = requireUser(request);
      const params = zParams(request.params);
      const body = updateCompanySchema.parse(request.body);
      const existing = await prisma.company.findFirst({ where: { id: params.companyId, ownerId: user.id } });
      if (!existing) throw new HttpError(404, "Company not found");
      const company = await prisma.company.update({
        where: { id: existing.id },
        data: body
      });
      return serializeCompany(company);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete("/api/companies/:companyId", async (request, reply) => {
    try {
      const user = requireUser(request);
      const params = zParams(request.params);
      const existing = await prisma.company.findFirst({ where: { id: params.companyId, ownerId: user.id } });
      if (!existing) throw new HttpError(404, "Company not found");
      await prisma.company.delete({
        where: { id: existing.id }
      });
      return { ok: true };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}

function zParams(params: unknown) {
  return {
    companyId: idSchema.parse((params as { companyId?: string }).companyId)
  };
}
