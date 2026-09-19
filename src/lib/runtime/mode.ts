/**
 * Runtime mode helpers. Demo mode is the safe default: it is only off when
 * the owner explicitly sets DAYPILOT_DEMO=false, and the UI shows a DEMO
 * DATA badge whenever it is on.
 */
export const isDemoMode = (env: Record<string, string | undefined> = process.env) => env.DAYPILOT_DEMO !== "false";

export type RuntimeInfo = {
  demo: boolean;
  localMode: boolean;
  environment: "development" | "production" | "test";
  version: string;
};

export function runtimeInfo(env: Record<string, string | undefined> = process.env): RuntimeInfo {
  const environment = env.NODE_ENV === "production" ? "production" : env.NODE_ENV === "test" ? "test" : "development";
  return { demo: isDemoMode(env), localMode: true, environment, version: env.npm_package_version ?? "0.1.0" };
}

/**
 * Prisma `where` fragments that hide fixture records when demo mode is off,
 * so a live session never shows fictional emails, documents or proposals.
 */
export const demoItemFilter = () => (isDemoMode() ? {} : { NOT: { sourceId: { startsWith: "demo-" } } });
export const demoDocumentFilter = () => (isDemoMode() ? {} : { NOT: { id: { startsWith: "demo-" } } });
// `NOT contains` alone would also drop rows whose sourceRef is NULL (SQL three-valued logic),
// which hid every agent proposal created without a source. Null must be allowed explicitly.
export const demoPendingFilter = () => (isDemoMode() ? {} : { OR: [{ sourceRef: null }, { NOT: { sourceRef: { contains: '"id":"demo-' } } }] });
