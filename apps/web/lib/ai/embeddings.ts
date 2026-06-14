import OpenAI from "openai";

const MODEL = "text-embedding-3-small";
const DIMENSIONS = 1536;

let openaiClient: OpenAI | null = null;

function getClient(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY not set. Configure it in Settings to enable semantic memory.");
    openaiClient = new OpenAI({ apiKey });
  }
  return openaiClient;
}

export function resetEmbeddingClient() {
  openaiClient = null;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const client = getClient();
  const input = text.slice(0, 8000);

  const res = await client.embeddings.create({ model: MODEL, input, dimensions: DIMENSIONS });
  return res.data[0].embedding;
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const client = getClient();
  const inputs = texts.map((t) => t.slice(0, 8000));

  const res = await client.embeddings.create({ model: MODEL, input: inputs, dimensions: DIMENSIONS });
  return res.data.map((d) => d.embedding);
}

export { DIMENSIONS };
