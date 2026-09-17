import dotenv from "dotenv";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { demoDocument } from "../src/lib/demo/fixtures";

dotenv.config({ path: ".env.local" });
const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./dev.db" }) });

async function main() {
  await db.document.upsert({ where: { id: demoDocument.id }, update: {}, create: {
    id: demoDocument.id,
    filename: demoDocument.filename,
    extractedText: demoDocument.text,
  } });
  console.log("Demo document seeded. Run the demo brief to analyze sources.");
}

main().finally(() => db.$disconnect());
