# contributing to couchcircle

glad you're here. quick orientation before you open a PR.

---

## running it locally

```bash
npm install
npm run dev          # Next.js dev server — http://localhost:3000
npm run dev:party    # realtime server (wrangler dev) — ws://localhost:1999
```

both need to run at the same time. open two terminals or use your
preferred process manager. environment variables go in `.env.local`
(not committed — see ARCHITECTURE.md for what's expected).

---

## what CI checks

every PR and push to `main` runs **ci.yml**:

1. `npm ci` — clean install, fully reproducible
2. `npm run typecheck` — app and Worker code, no type errors allowed
3. `npm run build` — Next.js must build clean
4. gitleaks secret scan — nothing sensitive sneaks in
5. `wrangler dev` boots on port 1999, then
   `node scripts/load-test.mjs 127.0.0.1:1999 8` hammers it with 8
   concurrent clients and asserts join latency, broadcast fan-out, and
   room-full rejection. all checks must pass — this step is not
   `continue-on-error`.

PRs cannot merge until the `ci` status check is green.

---

## how deploys work

pushing to `main` triggers **deploy.yml** (after CI):

1. **realtime Worker** — `npm run deploy:realtime` (`wrangler deploy`) with the
   `ALLOWED_ORIGINS` allowlist, then a lobby smoke test against `REALTIME_HOST` (the
   repository variable, or the default host).
2. **smoke test** — curls the Vercel homepage.

the whole deploy job skips cleanly when the Cloudflare secrets are missing
(forks, or before setup). the Next.js front-end is deployed by Vercel's Git
integration, not by this workflow.

---

## deploying your own couch

see [README → deployment](README.md#deployment) for the secrets, variables and
frontend environment variable. `GITLEAKS_LICENSE` is only needed for private
repos.

---

## a note on scope

the product has a binding contract in **ARCHITECTURE.md** and
**CONCEPTS.md**. read both before touching anything in `party/`,
`lib/`, or the sync engine. the copy voice matters — see CONCEPTS.md
§"canon copy".

questions → open an issue or drop a note in a PR.
