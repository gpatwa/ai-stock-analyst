import type { FastifyRequest } from "fastify";
import { HttpError } from "../lib/http.js";
import { verifyAccessToken } from "./tokens.js";

export function requireUser(request: FastifyRequest) {
  const header = request.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined;

  if (!token) {
    throw new HttpError(401, "Missing bearer token");
  }

  const payload = verifyAccessToken(token);
  return {
    id: payload.sub,
    email: payload.email
  };
}
