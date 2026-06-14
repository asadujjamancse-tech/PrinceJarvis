import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

// Prisma CLI only loads .env, not .env.local — manually load .env.local so
// ADMIN_EMAIL / ADMIN_PASSWORD are available when running `prisma db seed`.
const envLocalPath = path.resolve(__dirname, "../.env.local");
if (fs.existsSync(envLocalPath)) {
  const lines = fs.readFileSync(envLocalPath, "utf-8").split("\n");
  for (const line of lines) {
    const match = line.match(/^\s*([^#=]+?)\s*=\s*"?([^"]*)"?\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2];
    }
  }
}

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL ?? "prince@jarvis.local";
  const password = process.env.ADMIN_PASSWORD ?? "changeme";
  const name = process.env.ADMIN_NAME ?? "Prince";

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`User ${email} already exists — skipping seed.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.create({ data: { email, passwordHash, name } });
  console.log(`Created user: ${email}`);

  const defaults = [
    { key: "aiProvider", value: "ollama" },
    { key: "aiModel", value: "qwen3:8b" },
    { key: "OLLAMA_ENDPOINT", value: "http://localhost:11434" },
    { key: "OLLAMA_MODEL", value: "qwen3:8b" },
    { key: "memoryAutoExtract", value: "true" },
    { key: "theme", value: "dark" },
  ];

  for (const setting of defaults) {
    await prisma.settings.upsert({
      where: { key: setting.key },
      create: setting,
      update: {},
    });
  }
  console.log("Default settings seeded.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
