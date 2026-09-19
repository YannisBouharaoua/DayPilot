-- AlterTable
ALTER TABLE "ActionItem" ADD COLUMN "sourceAt" DATETIME;
ALTER TABLE "ActionItem" ADD COLUMN "sourceFrom" TEXT;
ALTER TABLE "ActionItem" ADD COLUMN "sourceTitle" TEXT;
ALTER TABLE "ActionItem" ADD COLUMN "sourceUrl" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PendingAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "toolName" TEXT NOT NULL,
    "arguments" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    "requestedBy" TEXT NOT NULL DEFAULT 'agent',
    "sourceRef" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" DATETIME,
    "executedAt" DATETIME,
    "completedAt" DATETIME,
    "error" TEXT,
    "result" TEXT
);
INSERT INTO "new_PendingAction" ("arguments", "createdAt", "error", "executedAt", "explanation", "id", "result", "status", "toolName") SELECT "arguments", "createdAt", "error", "executedAt", "explanation", "id", "result", "status", "toolName" FROM "PendingAction";
DROP TABLE "PendingAction";
ALTER TABLE "new_PendingAction" RENAME TO "PendingAction";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Map legacy statuses onto the explicit approval lifecycle.
UPDATE "PendingAction" SET "status" = 'PENDING_APPROVAL' WHERE "status" = 'PENDING';
UPDATE "PendingAction" SET "status" = 'COMPLETED', "completedAt" = COALESCE("completedAt", "executedAt") WHERE "status" = 'EXECUTED';
UPDATE "PendingAction" SET "completedAt" = COALESCE("completedAt", "executedAt") WHERE "status" = 'FAILED';
