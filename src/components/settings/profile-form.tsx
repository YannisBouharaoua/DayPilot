"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { requestJson, toClientError, type ClientError } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { ErrorState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";

/** The first name IRO greets the user with. Saved through the preferences API. */
export function ProfileForm() {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClientError | null>(null);

  useEffect(() => {
    let active = true;
    requestJson<{ name: string | null }>("/api/v1/preferences").then((prefs) => { if (active) { setName(prefs.name ?? ""); setSaved(prefs.name ?? ""); } }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function save() {
    setBusy(true); setError(null);
    try {
      const prefs = await requestJson<{ name: string | null }>("/api/v1/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      setSaved(prefs.name ?? ""); toast({ tone: "success", title: t.settings.nameSaved }); router.refresh();
    } catch (cause) { setError(toClientError(cause)); }
    finally { setBusy(false); }
  }

  return <form className="profile-form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <Field label={t.settings.name} htmlFor="profile-name"><Input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} placeholder={t.settings.namePlaceholder} maxLength={60} autoComplete="given-name"/></Field>
    <Button type="submit" variant="primary" disabled={busy || name.trim() === saved}><Check aria-hidden="true"/> {t.settings.saveName}</Button>
    <ErrorState compact error={error}/>
  </form>;
}
