import bcrypt from "bcryptjs";
import type { FastifyInstance, FastifyReply } from "fastify";
import { authResponseSchema, loginSchema, registerSchema } from "@ai-stock-analyst/shared";
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { HttpError, sendError } from "../lib/http.js";
import { hashRefreshToken, issueRefreshToken, signAccessToken } from "./tokens.js";
import { requireUser } from "./requireUser.js";

const refreshCookieName = "refreshToken";

function setRefreshCookie(reply: FastifyReply, token: string) {
  reply.setCookie(refreshCookieName, token, {
    path: "/api/auth/refresh",
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    domain: env.COOKIE_DOMAIN,
    maxAge: env.REFRESH_TOKEN_DAYS * 24 * 60 * 60
  });
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/register", async (request, reply) => {
    try {
      const body = registerSchema.parse(request.body);
      const existing = await prisma.user.findUnique({ where: { email: body.email } });
      if (existing) throw new HttpError(409, "Email is already registered");

      const user = await prisma.user.create({
        data: {
          email: body.email,
          passwordHash: await bcrypt.hash(body.password, 12)
        },
        select: { id: true, email: true }
      });

      const refresh = await issueRefreshToken(user.id);
      setRefreshCookie(reply, refresh.token);
      return authResponseSchema.parse({
        accessToken: signAccessToken(user),
        user
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/auth/login", async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      const user = await prisma.user.findUnique({ where: { email: body.email } });
      if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
        throw new HttpError(401, "Invalid email or password");
      }

      const refresh = await issueRefreshToken(user.id);
      setRefreshCookie(reply, refresh.token);
      return authResponseSchema.parse({
        accessToken: signAccessToken(user),
        user: { id: user.id, email: user.email }
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/auth/refresh", async (request, reply) => {
    try {
      const token = request.cookies[refreshCookieName];
      if (!token) throw new HttpError(401, "Missing refresh token");

      const existing = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashRefreshToken(token) },
        include: { user: { select: { id: true, email: true } } }
      });

      if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
        throw new HttpError(401, "Invalid or expired refresh token");
      }

      await prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() }
      });

      const refresh = await issueRefreshToken(existing.user.id);
      setRefreshCookie(reply, refresh.token);
      return authResponseSchema.parse({
        accessToken: signAccessToken(existing.user),
        user: existing.user
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/auth/logout", async (request, reply) => {
    try {
      const token = request.cookies[refreshCookieName];
      if (token) {
        await prisma.refreshToken.updateMany({
          where: { tokenHash: hashRefreshToken(token), revokedAt: null },
          data: { revokedAt: new Date() }
        });
      }

      reply.clearCookie(refreshCookieName, { path: "/api/auth/refresh" });
      return { ok: true };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/auth/me", async (request, reply) => {
    try {
      const user = requireUser(request);
      return { user };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
