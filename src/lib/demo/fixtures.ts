export const demoEmails = [
  {
    id: "demo-confirm-saturday",
    from: "Acme Academy <team@acme.example>",
    subject: "Saturday availability",
    body: "Can you confirm your availability for Saturday before Friday?",
    receivedAt: "2026-09-17T09:00:00.000Z",
  },
  {
    id: "demo-invoice-autocharge",
    from: "Billing <billing@example.test>",
    subject: "Your €82 invoice",
    body: "Your €82 invoice will be automatically charged tomorrow.",
    receivedAt: "2026-09-17T10:00:00.000Z",
  },
  {
    id: "demo-promotion",
    from: "Deals <deals@example.test>",
    subject: "Weekend sale",
    body: "50% off this weekend.",
    receivedAt: "2026-09-17T11:00:00.000Z",
  },
] as const;

export const demoDocument = {
  id: "demo-administrative-document",
  filename: "demo-administrative-document.pdf",
  text: "Please provide the requested documents before September 30.",
} as const;

export const demoCalendar = [
  { id: "demo-dentist", title: "Dentist", start: "2026-09-18T10:00:00+02:00", end: "2026-09-18T10:30:00+02:00" },
  { id: "demo-gym", title: "Gym", start: "2026-09-18T18:30:00+02:00", end: "2026-09-18T19:30:00+02:00" },
] as const;
