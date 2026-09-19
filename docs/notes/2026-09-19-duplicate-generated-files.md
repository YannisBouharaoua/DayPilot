# Duplicate "name 2.ext" files under `.next/` and `src/generated/`

**Symptom.** After `next build` (or `npm run build`) runs while `next dev` is up, copies named
`routes.d 2.ts`, `cache-life.d 2.ts`, `validator 2.ts`, `…chunk… 2.js`, `src/generated/prisma/models/Task 2.ts`,
etc. appear next to the originals (≈1 100 files seen on 2026-09-19). `tsc --noEmit` then fails with
`TS6200 … conflict` / `TS2300 Duplicate identifier` because `tsconfig.json` includes `.next/types/**/*.ts`.

**What was established (time-boxed, 2026-09-19).**
- The copies are byte-identical to the *previous* version of the file and keep its old mtime
  (e.g. copy dated 12:30:24 created by the build at 12:55). Something preserves the old file under a
  ` 2` suffix when the build overwrites it.
- `next typegen` alone and `prisma generate` alone do not create them; only `next build` did, and only
  while the dev server was running.
- Not iCloud: the project directory carries no file-provider attributes and deleted copies are not
  restored by a sync agent (checked over 75 s).
- Next 16 documents concurrent `dev`/`build` as supported (`.next/dev` vs `.next`), so this is
  environment-specific (macOS, this machine) and not a Next feature. Root cause not identified.

- One copy was also found under source: `src/lib/agent/chat 2.ts` (an older version of `chat.ts`,
  dated 02:25 the same day). Such a copy compiles as a separate module and can silently keep stale
  code around, so `src/` copies are listed, never deleted automatically.

**Safe cleanup.** `npm run clean:dups` (`scripts/clean-duplicates.mjs`) removes a `name N.ext` file only
under `.next/`, `src/generated/` and `dist/`, and only when `name.ext` still exists. Nothing under `src/`
proper is touched. Run it when `tsc` complains, or avoid running `next build` while `next dev` is up.
