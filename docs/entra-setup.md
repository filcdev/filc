# Entra (Microsoft) OAuth setup

Sign-in via Microsoft Entra ID (formerly Azure Active Directory) is the app's social login provider, backed by better-auth.

Notification email is a separate integration, with its own Entra app and Exchange mailbox scope: see [email-setup.md](email-setup.md).

## 1. Register an application

Follow only the **Register an application** section of the [Microsoft Entra ID quickstart](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app) — sign in with the organization's Microsoft account.

| Field                   | Value                                                    |
| ----------------------- | -------------------------------------------------------- |
| Name                    | `Filc indev`                                             |
| Supported account types | Accounts in this organizational directory only           |
| Redirect URI            | Web: `http://localhost:3000/api/auth/callback/microsoft` |

After registering, note the **Application (client) ID** and **Directory (tenant) ID** from the overview page.

## 2. Generate a client secret

1. In the app registration, open **Certificates & secrets** → **Client secrets**.
2. **New client secret**, add a description (e.g. "Filc indev secret") and an expiration period.
3. Copy the generated **Value** immediately — it is only shown once.

## 3. Configure environment

Add to `apps/chronos/.env`:

```env
CHRONOS_ENTRA_TENANT_ID=your-tenant-id
CHRONOS_ENTRA_CLIENT_ID=your-client-id
CHRONOS_ENTRA_CLIENT_SECRET=your-client-secret
```

The callback is served by better-auth at `{CHRONOS_BASE_URL}/api/auth/callback/microsoft` — keep the redirect URI in sync with `CHRONOS_BASE_URL`.

Previews are the one exception to `CHRONOS_ENTRA_CLIENT_SECRET`: they hand the
code exchange to production, so they run without it — see §4.

## 4. Preview deployments

Entra does not accept wildcard redirect URIs, and registering one URI per pull
request does not scale (and is capped at 256). Preview deployments therefore
authenticate through the production origin using better-auth's OAuth proxy:

1. Add the production callback to the same app registration, e.g.
   `https://filc.petrik.hu/api/auth/callback/microsoft`. This is the only URI
   Entra needs for previews.
2. Set both of these in every environment that should authenticate:

   ```env
   CHRONOS_OAUTH_PROXY_URL=https://filc.petrik.hu
   CHRONOS_OAUTH_PROXY_SECRET=<openssl rand -base64 32>
   ```

   The URL is the origin Entra knows. The secret must be **identical** in
   production and every preview — it encrypts the profile that travels between
   them — and is separate from `CHRONOS_AUTH_SECRET`, so a leaked preview secret
   cannot forge production sessions. Without both values the plugin is not
   registered and nothing changes.

The flow: the preview redirects to Entra asking for the _production_ callback →
production exchanges the code, then redirects the browser to the preview's
`/api/auth/oauth-proxy-callback` with an encrypted profile → the preview
decrypts it and creates the user and session in its own database. Production
never writes preview users, and a preview never holds the Entra client secret:
it needs only `CHRONOS_ENTRA_CLIENT_ID` and `CHRONOS_ENTRA_TENANT_ID`, which are
enough to build the authorization redirect. Chronos enforces the same split —
`CHRONOS_ENTRA_CLIENT_SECRET` is required unless `CHRONOS_OAUTH_PROXY_URL`
points at another origin — so the origin that terminates the flow still refuses
to start without it.

Chronos sets the plugin's `currentURL` from `CHRONOS_BASE_URL`, which each
preview container sets to its own hostname; that value is where the profile is
handed back to, so it must be the public HTTPS origin.

## 5. Profile pictures

Entra serves the account photo as raw bytes, which better-auth inlines into the
profile as a `data:image/jpeg;base64,…` URI. Kernel imports it instead
(`packages/kernel/src/auth/avatars.ts`): the bytes are stored in object storage
under a content-addressed name and only the resulting
`/api/users/avatars/<sha256>.<ext>` URL is persisted in `user.image` and carried
through the OAuth proxy redirect. That keeps roughly 7 KB of base64 out of the
callback URL and out of the row (better-auth#8338); with storage unset or
failing, the picture is dropped and the UI falls back to the user's initials
rather than failing the sign-in.

The object is written by the environment that handles the callback, so a preview
sharing no bucket with production stores a URL its own storage cannot answer —
the avatar then renders as initials there. Users can still upload their own
picture from Settings → Profile, which always writes to the local environment.

## 6. The preview runtime needs a bigger request head

A proxied sign-in sends the entire encrypted login payload in a query string:
the profile claims, the Entra access, ID and refresh tokens, and the OAuth
state, **hex-encoded** (two characters per byte). A real login lands at roughly
15–25 KB of URL, and accounts with many group claims go past 30 KB.

Bun's HTTP server caps the whole request head (request line plus headers) at
16 KiB by default and answers `431 Request Header Fields Too Large` before a
route ever runs — which is what a preview deployment hits when the browser
follows production's redirect back to it. Removing the profile photo is not
enough on its own; the tokens alone are most of the payload.

The API raises that cap in code: at startup it sets node:http's `maxHeaderSize`
from `CHRONOS_MAX_HTTP_HEADER_SIZE` (see `apps/chronos/src/index.ts`),
defaulting to 65536. That setter is undocumented and verified on Bun 1.5.0; the
image pins `oven/bun:1.5.0`. If a future Bun drops it, the 431s come back and
the only trace is the startup `request head cap applied` debug line and the
`maxHeaderSize` it reads back. 65536 covers the payloads measured above with
room to spare; drop it to `16384` to return to Bun's default, which nothing in
the API needs except this flow. The image entrypoint also passes
`--max-http-header-size=${CHRONOS_MAX_HTTP_HEADER_SIZE:-65536}` as a
launch-level default; the value set in code wins. An environment with its own
launch command needs nothing special beyond running the app.
