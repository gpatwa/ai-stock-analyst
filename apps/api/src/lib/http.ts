import type { FastifyReply } from "fastify";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
  }
}

export function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: "ValidationError",
      message: "Request validation failed",
      details: error.flatten()
    });
  }

  if (error instanceof HttpError) {
    return reply.status(error.statusCode).send({
      error: "HttpError",
      message: error.message
    });
  }

  console.error(error);
  return reply.status(500).send({
    error: "InternalServerError",
    message: "Unexpected server error"
  });
}

export function toIsoDate(value: Date | string | null | undefined) {
  if (!value) return value;
  return typeof value === "string" ? value : value.toISOString();
}
