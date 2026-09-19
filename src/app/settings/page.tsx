import { Suspense } from "react";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";
export default function SettingsPage() {
  return <Suspense fallback={null}><SettingsClient/></Suspense>;
}
