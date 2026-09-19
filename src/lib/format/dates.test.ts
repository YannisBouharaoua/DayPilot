import { describe, expect, it } from "vitest";
import { dayLabel, formatDateOnly, formatDeadline, formatWhen } from "./dates";

const now = new Date(2026, 8, 18, 12, 0, 0); // Sep 18 2026, local time

describe("date formatting", () => {
  it("uses Today / Tomorrow / short dates", () => {
    expect(dayLabel(new Date(2026, 8, 18, 14, 30), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 8, 19, 9, 0), now)).toBe("Tomorrow");
    expect(dayLabel(new Date(2026, 8, 24, 18, 0), now)).toBe("Sep 24");
    expect(dayLabel(new Date(2027, 0, 3), now)).toBe("Jan 3, 2027");
  });

  it("formats time in the viewer's local timezone", () => {
    expect(formatWhen(new Date(2026, 8, 18, 14, 30), now)).toBe("Today · 14:30");
    expect(formatWhen(new Date(2026, 8, 19, 9, 0), now)).toBe("Tomorrow · 09:00");
    expect(formatWhen(new Date(2026, 8, 24, 18, 0), now)).toBe("Sep 24 · 18:00");
  });

  it("renders date-only deadlines without a timezone shift", () => {
    expect(formatDateOnly("2026-09-18T00:00:00.000Z", now)).toBe("Today");
    expect(formatDateOnly("2026-09-30T00:00:00.000Z", now)).toBe("Sep 30");
    expect(formatDateOnly("2026-09-10T00:00:00.000Z", now)).toBe("Sep 10 · overdue");
    expect(formatDeadline("2026-09-30T00:00:00.000Z", now)).toBe("Sep 30");
  });
});
