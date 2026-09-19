import { CodexAppServer } from "./client";
import { CodexAccountManager } from "./account-manager";
import { prismaConnectionStore, prismaThreadCleanup } from "./connection-store";

/**
 * The process-wide CodexAccountManager (one per IRO backend instance), wired
 * to the real App Server client and the Prisma store. Started lazily; runs
 * the idle-eviction loop and stops every user process on shutdown.
 */
function create() {
  const manager = new CodexAccountManager({
    store: prismaConnectionStore,
    threads: prismaThreadCleanup,
    createClient: (home) => new CodexAppServer({ codexHome: home.path, cwd: process.cwd() }),
  });
  manager.startEvictionLoop();
  const stop = () => { void manager.shutdownAll(); };
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, stop);
  process.once("beforeExit", stop);
  return manager;
}

const globalRef = globalThis as unknown as { iroCodexAccounts?: CodexAccountManager };
export function codexAccounts(): CodexAccountManager {
  if (!globalRef.iroCodexAccounts) globalRef.iroCodexAccounts = create();
  return globalRef.iroCodexAccounts;
}
