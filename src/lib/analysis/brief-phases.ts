import type { Locale } from "@/lib/i18n/types";

/** Real steps of a brief run, shared by the server (progress events) and the client (labels). */
export type BriefPhase = "scanning" | "documents" | "calendar" | "thinking" | "writing";
export const briefPhaseOrder: BriefPhase[] = ["scanning", "documents", "calendar", "thinking", "writing"];

const labels: Record<Locale, Record<BriefPhase, string>> = {
  en: { scanning: "Scanning Gmail…", documents: "Reading documents…", calendar: "Checking your calendar…", thinking: "Identifying priorities…", writing: "Preparing your brief…" },
  fr: { scanning: "Analyse de Gmail…", documents: "Lecture des documents…", calendar: "Vérification de l'agenda…", thinking: "Identification des priorités…", writing: "Rédaction du brief…" },
};
export const briefPhaseLabels = labels.en;
export const briefPhaseLabelsFor = (locale: Locale) => labels[locale];

/** Section headings the brief must use, so the narrative matches the interface language. */
export const briefHeadings: Record<Locale, { attention: string; today: string; upcoming: string; fyi: string }> = {
  en: { attention: "Needs attention", today: "Today", upcoming: "Upcoming", fyi: "FYI" },
  fr: { attention: "À traiter", today: "Aujourd'hui", upcoming: "À venir", fyi: "Pour info" },
};
export const languageName: Record<Locale, string> = { en: "English", fr: "French" };
