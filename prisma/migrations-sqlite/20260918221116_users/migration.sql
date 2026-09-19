-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT,
    "name" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- The single local owner. Every existing row is attached to it through the "local" column defaults below.
INSERT INTO "User" ("id", "name", "createdAt") VALUES ('local', 'Local owner', CURRENT_TIMESTAMP);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ActionItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
    "summary" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "action" TEXT,
    "priority" TEXT NOT NULL,
    "deadline" DATETIME,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "requiresAction" BOOLEAN NOT NULL,
    "suggestedAction" TEXT,
    "sourceTitle" TEXT,
    "sourceFrom" TEXT,
    "sourceAt" DATETIME,
    "sourceUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ActionItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ActionItem" ("action", "category", "createdAt", "deadline", "id", "priority", "reason", "requiresAction", "sourceAt", "sourceFrom", "sourceId", "sourceTitle", "sourceType", "sourceUrl", "suggestedAction", "summary") SELECT "action", "category", "createdAt", "deadline", "id", "priority", "reason", "requiresAction", "sourceAt", "sourceFrom", "sourceId", "sourceTitle", "sourceType", "sourceUrl", "suggestedAction", "summary" FROM "ActionItem";
DROP TABLE "ActionItem";
ALTER TABLE "new_ActionItem" RENAME TO "ActionItem";
CREATE UNIQUE INDEX "ActionItem_userId_sourceType_sourceId_key" ON "ActionItem"("userId", "sourceType", "sourceId");
CREATE TABLE "new_AgentSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
    "threadId" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AgentSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AgentSession" ("id", "threadId", "updatedAt") SELECT "id", "threadId", "updatedAt" FROM "AgentSession";
DROP TABLE "AgentSession";
ALTER TABLE "new_AgentSession" RENAME TO "AgentSession";
CREATE UNIQUE INDEX "AgentSession_userId_key" ON "AgentSession"("userId");
CREATE TABLE "new_Conversation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
    "title" TEXT,
    "threadId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Conversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Conversation" ("createdAt", "id", "threadId", "title", "updatedAt") SELECT "createdAt", "id", "threadId", "title", "updatedAt" FROM "Conversation";
DROP TABLE "Conversation";
ALTER TABLE "new_Conversation" RENAME TO "Conversation";
CREATE INDEX "Conversation_userId_updatedAt_idx" ON "Conversation"("userId", "updatedAt");
CREATE TABLE "new_Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
    "filename" TEXT NOT NULL,
    "extractedText" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Document_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Document" ("createdAt", "extractedText", "filename", "id") SELECT "createdAt", "extractedText", "filename", "id" FROM "Document";
DROP TABLE "Document";
ALTER TABLE "new_Document" RENAME TO "Document";
CREATE TABLE "new_GoogleConnection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
    "email" TEXT,
    "encryptedRefreshToken" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "connectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoogleConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_GoogleConnection" ("connectedAt", "email", "encryptedRefreshToken", "id", "scope") SELECT "connectedAt", "email", "encryptedRefreshToken", "id", "scope" FROM "GoogleConnection";
DROP TABLE "GoogleConnection";
ALTER TABLE "new_GoogleConnection" RENAME TO "GoogleConnection";
CREATE UNIQUE INDEX "GoogleConnection_userId_key" ON "GoogleConnection"("userId");
CREATE TABLE "new_PendingAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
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
    "result" TEXT,
    CONSTRAINT "PendingAction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PendingAction" ("arguments", "completedAt", "createdAt", "decidedAt", "error", "executedAt", "explanation", "id", "requestedBy", "result", "sourceRef", "status", "toolName") SELECT "arguments", "completedAt", "createdAt", "decidedAt", "error", "executedAt", "explanation", "id", "requestedBy", "result", "sourceRef", "status", "toolName" FROM "PendingAction";
DROP TABLE "PendingAction";
ALTER TABLE "new_PendingAction" RENAME TO "PendingAction";
CREATE INDEX "PendingAction_userId_status_idx" ON "PendingAction"("userId", "status");
CREATE TABLE "new_ProcessedSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "processedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProcessedSource_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ProcessedSource" ("id", "processedAt", "sourceId", "sourceType") SELECT "id", "processedAt", "sourceId", "sourceType" FROM "ProcessedSource";
DROP TABLE "ProcessedSource";
ALTER TABLE "new_ProcessedSource" RENAME TO "ProcessedSource";
CREATE UNIQUE INDEX "ProcessedSource_userId_sourceType_sourceId_key" ON "ProcessedSource"("userId", "sourceType", "sourceId");
CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL DEFAULT 'local',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "dueAt" DATETIME,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Task_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("createdAt", "description", "dueAt", "id", "priority", "sourceId", "sourceType", "status", "title", "updatedAt") SELECT "createdAt", "description", "dueAt", "id", "priority", "sourceId", "sourceType", "status", "title", "updatedAt" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE INDEX "Task_userId_status_idx" ON "Task"("userId", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
