# Google OAuth setup

These are the manual steps the IRO owner must perform. IRO cannot create a Google Cloud project, grant your Google account access, or supply your OAuth credentials. Demo mode needs none of these steps.

## 1. Create and configure a Google Cloud project

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project or select one you own. Keep the same project selected throughout setup.
2. Open **APIs & Services → Library**. Find **Gmail API** and click **Enable**. Repeat for **Google Calendar API**. Google documents the [API enablement steps](https://developers.google.com/workspace/guides/enable-apis).
3. Open **Google Auth platform → Branding** and configure the OAuth consent screen: app name **IRO**, your support email, and the requested contact information. In **Audience**, choose **External** for a personal Google account, or **Internal** only if your Workspace organization permits it. For External + Testing, add your own Google account under **Test users**. In **Data Access**, add the three scopes listed below and save. Google documents the [consent screen configuration](https://developers.google.com/workspace/guides/configure-oauth-consent).
4. Open **Google Auth platform → Clients → Create client**. Choose **Web application** and name it **IRO local**. Under **Authorized redirect URIs**, add exactly:

       http://127.0.0.1:3000/api/google/callback

   Then click **Create** and copy the **Client ID** and **Client secret**. The scheme, host, port, path, and trailing slash must exactly match <code>GOOGLE_REDIRECT_URI</code>; otherwise Google returns <code>redirect_uri_mismatch</code>. The server-side [OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server) explains this match. No Authorized JavaScript origin is required for IRO's server-side flow.

## 2. Set local credentials

In the repository:

    cp .env.example .env.local
    openssl rand -hex 32

Paste the generated 64-character value into <code>DAYPILOT_ENCRYPTION_KEY</code>. Put the Client ID and Client secret in <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code>. Keep <code>GOOGLE_REDIRECT_URI=http://127.0.0.1:3000/api/google/callback</code>. Change <code>DAYPILOT_DEMO=false</code>. The local file is ignored by Git; never commit it or paste these values into an issue.

Run <code>npm run db:migrate</code> and <code>npm run db:seed</code> if you have not initialized the database yet. Start or restart with <code>npm run dev</code>. Open **http://127.0.0.1:3000/settings** in a normal browser and click **Connect Google**. Review Google's consent screen and authorize your own account. IRO returns to Settings and stores an encrypted refresh token locally. Use the same host in the browser and redirect URI so the temporary state cookie is present at callback.

## Requested scopes

| Scope | Why IRO requests it |
| --- | --- |
| <code>gmail.readonly</code> | Search and read message content for classification. |
| <code>gmail.compose</code> | Create a draft only after approval. |
| <code>calendar.events</code> | Read events, find open slots, and create an event after approval. |

Google classifies both Gmail scopes as **restricted**. Its <code>gmail.compose</code> permission technically also permits sending, but IRO implements only <code>users.drafts.create</code>; it has no Gmail send route or tool. The Calendar permission permits more event operations than this app implements. These are the narrowest scopes that support the V0.1 operations exposed by Google's APIs. See the official [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), [draft creation](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.drafts/create), and [Calendar scopes](https://developers.google.com/workspace/calendar/api/auth).

For a personal Testing project, your account must be a test user. Google's External + Testing refresh tokens for these scopes generally expire after seven days, so reconnect if reads start failing. Wider public distribution with restricted Gmail scopes may require Google's OAuth verification and security assessment; the [Google OAuth token guide](https://developers.google.com/identity/protocols/oauth2) and [restricted-scope verification guide](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification) describe those requirements. V0.1 is intended for the owner's local use.

## Troubleshooting

- **Google settings says disconnected:** check the three OAuth values, encryption key, enabled APIs, test-user list, and restart the server after changing <code>.env.local</code>.
- **<code>redirect_uri_mismatch</code>:** compare the exact URI in Google Auth platform with <code>GOOGLE_REDIRECT_URI</code>. Do not switch between <code>localhost</code> and <code>127.0.0.1</code>.
- **Access blocked or app unverified:** confirm your account is a test user and check the Google project publishing status and scope configuration.
- **<code>invalid_grant</code> after days of use:** the refresh token may have expired or been revoked; click **Reconnect Google**.
- **No live Gmail or Calendar data:** set <code>DAYPILOT_DEMO=false</code>, restart, and run a new brief. In demo mode the app deliberately uses fictional sources and simulates Google writes.
