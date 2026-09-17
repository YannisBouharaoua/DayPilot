import dotenv from "dotenv";
import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { dirname, resolve } from "node:path";

dotenv.config({ path: ".env.local" });
const url = process.env.DATABASE_URL ?? "file:./dev.db";
if (!url.startsWith("file:")) throw new Error("V0.1 supports a local SQLite file only");
const name = url.slice(5).split("?")[0];
const filename = resolve(process.cwd(), name);
mkdirSync(dirname(filename), { recursive: true });
if (!existsSync(filename)) closeSync(openSync(filename, "a"));
