import OpenAI from "openai";
import { env } from "../config/env.js";
import { HttpError } from "../lib/http.js";

let client: OpenAI | undefined;

function openai() {
  if (!env.OPENAI_API_KEY) {
    throw new HttpError(400, "OPENAI_API_KEY is required for embeddings and analysis");
  }

  client ??= new OpenAI({ apiKey: env.OPENAI_API_KEY });
  return client;
}

export async function createEmbedding(input: string) {
  const [embedding] = await createEmbeddings([input]);
  return embedding;
}

export async function createEmbeddings(inputs: string[]) {
  if (inputs.length === 0) return [];

  const response = await openai().embeddings.create({
    model: env.OPENAI_EMBEDDING_MODEL,
    input: inputs
  });

  return response.data.map((item) => item.embedding);
}

export function getOpenAIClient() {
  return openai();
}
