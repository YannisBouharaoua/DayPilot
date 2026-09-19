-- CreateTable
CREATE TABLE "ChatGptConnection" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'disconnected',
    "accountEmail" TEXT,
    "accountType" TEXT,
    "planType" TEXT,
    "lastRateLimits" TEXT,
    "lastError" TEXT,
    "connectedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ChatGptConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
