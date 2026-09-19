import type { Metadata, Viewport } from "next";
import { Poppins, Roboto } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import { db } from "@/lib/db";
import { demoPendingFilter, isDemoMode } from "@/lib/runtime/mode";
import { currentUserId } from "@/lib/auth/user";
import { I18nProvider } from "@/lib/i18n/context";
import { resolveLocale } from "@/lib/i18n/server";
import { dictionary } from "@/lib/i18n";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], display: "swap", variable: "--font-roboto" });
const poppins = Poppins({ subsets: ["latin"], weight: ["500", "600"], display: "swap", variable: "--font-poppins" });

export async function generateMetadata(): Promise<Metadata> {
  const locale = await resolveLocale(await currentUserId());
  return locale === "fr"
    ? { title: "IRO — Assistant personnel", description: "IRO comprend vos emails, votre agenda, vos tâches et vos documents, prépare les actions et n'exécute rien sans votre accord." }
    : { title: "IRO — Personal assistant", description: "IRO understands your email, calendar, tasks and documents, prepares actions and never executes anything without your approval." };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f5f6f4" };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The one number the shell needs everywhere: proposals waiting on the user.
  const userId = await currentUserId();
  const locale = await resolveLocale(userId);
  const [awaiting, google] = await Promise.all([
    db.pendingAction.count({ where: { userId, status: "PENDING_APPROVAL", ...demoPendingFilter() } }).catch(() => 0),
    db.googleConnection.findUnique({ where: { userId }, select: { email: true } }).catch(() => null),
  ]);
  return <html lang={dictionary(locale).locale} className={`${roboto.variable} ${poppins.variable}`}><body><I18nProvider locale={locale}><AppShell demo={isDemoMode()} awaiting={awaiting} account={google?.email ?? null}>{children}</AppShell></I18nProvider></body></html>;
}
