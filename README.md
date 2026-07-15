# Anti-Cheat Backend — Device Trust Verification

Verifies Play Integrity tokens from the Android client, cross-references
device signals against a managed blocklist, and returns a trust decision.
The client never decides trust itself — this service is the source of truth.

## 1. One-time Google Cloud / Play Console setup

If you haven't linked Play Integrity yet:

1. In **Google Play Console**, open your app → **Setup → App integrity**.
2. Link a **Google Cloud project** to the app (or create a new one).
3. In that Cloud project's console, enable the **Play Integrity API**
   (APIs & Services → Library → search "Play Integrity API" → Enable).
4. Create a **service account** in that same Cloud project with the
   **"Play Integrity API"** IAM role (or a custom role with
   `playintegrity.decode` permission).
5. Generate a JSON key for that service account and download it.
6. Note your Cloud project's **project number** (not project ID) — you'll
   need this in the Android client's `requestIntegrityToken()` call
   (`cloudProjectNumber` parameter).

## 2. Local setup

```bash
npm install
cp .env.example .env
# edit .env:
#   - PACKAGE_NAME=your.app.package.name
#   - GOOGLE_APPLICATION_CREDENTIALS=./service-account-key.json
# place your downloaded service account JSON at that path
npm start
```

Server starts on `PORT` (default 8080). Check `GET /health` to confirm it's up.

**Note on storage**: this version stores data in a plain JSON file
(`anticheat-data.json`, path configurable via `DB_PATH` in `.env`) rather
than a real database. This is deliberate — it means `npm install` needs zero
native compilation (no Python, no C++ build tools), so it installs cleanly
on any machine. It's fine for local testing and small-scale use. Before any
real production deployment, swap `src/db.js` for a proper database
(Postgres, MySQL, etc.) — the JSON file has no real concurrency safety and
reads/writes the whole file on every operation.

## 3. API

### `POST /api/devicetrust/report`
Main ingestion endpoint — called by `DeviceTrustReport.kt` on the client.

Request body (matches the Kotlin `DeviceTrustReport.build()` output, plus
`accountId` and `nonce` which you'll need to add on the client side from
your own auth/session layer):

```json
{
  "accountId": "player_12345",
  "matchId": "match_abcde",
  "integrityToken": "<opaque token from Play Integrity>",
  "nonce": "<same nonce used to request the token, for replay protection>",
  "heuristicRiskScore": 15,
  "heuristicFindings": ["Build.TAGS contains test-keys"],
  "nativeSignals": { "tracerPid": 0, "isBeingTraced": false },
  "deviceModel": "Pixel 8",
  "deviceFingerprint": "google/husky/husky:14/..."
}
```

Response:
```json
{ "decision": "trusted" }
```
`decision` is one of `trusted`, `review`, `restricted`. Deliberately minimal
— don't expose which specific signal triggered the score, or you're handing
cheat developers a map for evasion testing.

### `GET /api/devicetrust/device-history/:fingerprint`
Returns recent reports tied to a device fingerprint — use this to catch
multi-accounting / ban evasion (same physical device, many different
accounts, several flagged as `restricted`).

### `GET /api/blocklist` / `POST /api/blocklist`
Manage the centrally-updated cheat-package blocklist. **Add real
authentication middleware before deploying** — these routes have none by
default.

## 4. What's NOT included yet (next steps)

- **Auth**: no session/JWT verification is wired in. `accountId` is trusted
  as-is from the request body, which is fine for local testing but NOT safe
  in production — bind it to your actual authenticated session.
- **Admin dashboard**: no UI for reviewing `review`-tier accounts yet.
- **Rate limiting**: add per-account/per-IP throttling on `/report` so a
  single device can't spam requests.
- **Production DB**: this uses a plain JSON file for storage (see note above)
  — swap for Postgres/MySQL before scaling past local testing or a small
  single-instance deployment.
- **Gameplay/behavioral heuristics**: this service only handles
  device-trust, not aim/movement statistical analysis — that's a separate,
  larger service depending on what match data you can access.
