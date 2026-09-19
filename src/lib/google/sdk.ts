/**
 * The two Google APIs IRO uses, loaded from their own modules.
 * `import { google } from "googleapis"` pulls the definitions of every
 * Google API (≈100 MB of heap per process, measured in Phase 2.6); the
 * per-API entry points only load Gmail, Calendar and the shared auth code.
 */
import { gmail, gmail_v1, auth as gmailAuth } from "googleapis/build/src/apis/gmail/index.js";
import { calendar, calendar_v3 } from "googleapis/build/src/apis/calendar/index.js";

export { gmail, calendar };
export type { gmail_v1, calendar_v3 };
/** OAuth2 client class (same as `google.auth.OAuth2`). */
export const OAuth2 = gmailAuth.OAuth2;
