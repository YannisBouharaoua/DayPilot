import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DayPilot",
  description: "Turns emails, documents and deadlines into concrete actions.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
