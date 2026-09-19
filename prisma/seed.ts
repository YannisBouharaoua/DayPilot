import { createPrismaClient } from "../src/lib/db";
import { demoDocument } from "../src/lib/demo/fixtures";

const db = createPrismaClient({ max: 1 });

async function main() {
  // The local owner: every row in the single-user build belongs to it.
  await db.user.upsert({ where: { id: "local" }, update: {}, create: { id: "local", name: "Local owner" } });
  await db.document.upsert({ where: { id: demoDocument.id }, update: {}, create: {
    id: demoDocument.id, userId: "local",
    filename: demoDocument.filename,
    extractedText: demoDocument.text,
  } });
  console.log("Demo document seeded. Run the demo brief to analyze sources.");
}

main().finally(() => db.$disconnect());
