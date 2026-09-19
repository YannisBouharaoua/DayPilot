function localTime(hour: number, minute = 0) {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

// Local noon keeps relative demo deadlines on the user's calendar day.
const demoReceivedAt = localTime(12);

export const demoEmails = [
  {
    id: "demo-confirm-saturday",
    from: "Acme Academy <team@acme.example>",
    subject: "Saturday availability",
    body: "Can you confirm your availability for Saturday before Friday?",
    receivedAt: demoReceivedAt,
  },
  {
    id: "demo-invoice-autocharge",
    from: "Billing <billing@example.test>",
    subject: "Your €82 invoice",
    body: "Your €82 invoice will be automatically charged tomorrow.",
    receivedAt: demoReceivedAt,
  },
  {
    id: "demo-promotion",
    from: "Deals <deals@example.test>",
    subject: "Weekend sale",
    body: "50% off this weekend.",
    receivedAt: demoReceivedAt,
  },
] as const;

export const demoDocument = {
  id: "demo-administrative-document",
  filename: "demo-administrative-document.pdf",
  text: "Please provide the requested documents before September 30.",
} as const;

export const demoCalendar = [
  { id: "demo-dentist", title: "Dentist", start: localTime(10), end: localTime(10, 30) },
  { id: "demo-gym", title: "Gym", start: localTime(18, 30), end: localTime(19, 30) },
] as const;
