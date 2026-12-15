<p align="center">
  <img src="frontend/public/logo.jpg" alt="PiProbe" width="220" height="240" />
</p>

<h1 align="center">PiProbe</h1>

<p align="center">
  <strong>Test Pi apps. Earn real Pi. Quality checks for the Pi app economy. Real feedback, before real launch.</strong><br />
  Developers registers quests for their apps and fund with Pi. Pioneers test. Approved work pays out. Closed quests build a public app trust score.
</p>

<p align="center">
  <a href="https://developers.minepi.com/docs"><img src="https://img.shields.io/badge/Pi-Platform_Docs-F48037?style=for-the-badge&logo=circle&logoColor=white" alt="Pi Platform Docs" /></a>
  <a href="https://sandbox.minepi.com/mobile-app-ui/app/piprobe-kjvv"><img src="https://img.shields.io/badge/Sandbox-Live_Probe-22c55e?style=for-the-badge" alt="Sandbox" /></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node" />
  <img src="https://img.shields.io/badge/Next.js-App_Router-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/Prisma-Postgres-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma" />
  <img src="https://img.shields.io/badge/License-PiOS-1c1712?style=for-the-badge" alt="PiOS" />
</p>

---

> **Field rule:** *Never trust the browser for money.*  
> Approve and complete every Pi payment on the server, against your own ledger — not against what the client claims.  


## Signal strip

| Probe | What it means |
| --- | --- |
| **Quest escrow** | One tester spot pays one tester. Developer funds `spots × Pi × 1.10` (10% fee inside the quote). New quests pay real Pi |
| **Pioneer submissions** | Findings under 20 characters, a rating outside 1–5, or a duplicate are `FLAGGED` and never paid |
| **72h silence rule** | Unreviewed `PENDING` work auto-approves. `FLAGGED` and `REJECTED` do not |
| **A2U payouts** | Row first, then Pi create → submit → complete. Unique `submissionId` blocks a second payout |
| **Drafts** | Only the creator sees **Draft quests**. After funding, the quest moves to **Open quests** |
| **AI scorecard** | Closed quest → OpenRouter free pool → themes + `App.healthScore`. **View stats** reloads submissions and that score |
| **Ledger law** | After every move: `funded = held + paid + refunded + fee` |


## Three roles, one surface

<p align="center">
  <img src="frontend/public/banner.png" alt="PiProbe — probe the surface, verify the signal" width="100%" />
</p>


```text
  DEV ──funds──▶  QUEST ESCROW  ──opens──▶  TESTER
                      │                        │
                      │   approve / 72h auto   │
                      ▼                        ▼
                 LEDGER + FEE              A2U PAYOUT
                      │
                      ▼
              AI REPORT → PUBLIC HEALTH SCORE
```

| Role | Job |
| --- | --- |
| **Developer** | Post a draft, fund it in real Pi, review submissions after it is funded |
| **Tester (Pioneer)** | Sign in via Pi SDK, take one spot, submit findings, earn real Pi plus reputation, streak, and level |
| **Platform** | Escrow, 10% fee, 15-minute jobs, payouts, refunds, AI reports, admin ledger check |

---

## The probe arc

Quest state is the spine. Money and AI hang off it — they never invent status.

```mermaid
stateDiagram-v2
  [*] --> DRAFT: create quest
  DRAFT --> FUNDING: Pi.createPayment (U2A)
  FUNDING --> FUNDED: server complete + FUND/HOLD/FEE
  FUNDED --> ACTIVE: open slots
  ACTIVE --> CLOSED: deadline / close
  FUNDING --> DRAFT: Pioneer cancels
  ACTIVE --> CANCELLED: cancel + refund path
  CLOSED --> [*]: AI report + health delta

  note right of FUNDING
    Stuck? 15m reconcile job
    reads Pi payment status
  end note
```

**Payment rails** (see [Pi payments](https://developers.minepi.com/docs)):

| Direction | When | Pattern |
| --- | --- | --- |
| **U2A** | Quest funding | Client `createPayment` → server approve → server complete → ledger |
| **A2U** | Approved / auto-approved submission | `Payout` row → backend SDK create / submit / complete |
| **Refund** | Cancel / unused escrow | Same A2U discipline; unique quest constraint |

New quests are stored as `MAINNET`. Funding, payout, and refund use that quest’s keys: `PI_MAINNET_API_KEY` and `PI_MAINNET_WALLET_SEED`. A quest still marked `TESTNET` uses `PI_NETWORK_API_KEY` and `PI_WALLET_SEED`. The server does not switch keys. The Sandbox cannot fund a Mainnet quest.

Incomplete payments are recovered on the next sign-in and by the 15-minute job. The browser’s “paid” screen is not the ledger.

---

## System design

Monorepo: `frontend` (Next.js) · `backend` (Fastify) · `shared` (money, ledger, reputation, types). `@piprobe/shared` exposes `src/client.ts` to the browser so the UI does not import `node:crypto`.

```mermaid
flowchart LR
  subgraph Client
    PiSDK[Pi SDK 2.0]
    Web[Next.js :3000]
  end

  subgraph Edge
    Proxy["/api proxy"]
  end

  subgraph Core
    API[Fastify :4000]
    Jobs[Jobs · 15m]
    Shared["@piprobe/shared"]
  end

  subgraph Data
    PG[(Postgres · Prisma)]
  end

  subgraph External
    PiAPI[Pi Platform API]
    OR[OpenRouter free pool]
  end

  PiSDK --> Web
  Web --> Proxy --> API
  API --> Shared
  API --> PG
  API --> PiAPI
  Jobs --> API
  Jobs --> PG
  Jobs --> PiAPI
  Jobs --> OR
```

| Layer | Responsibility |
| --- | --- |
| **Session** | Access token → `GET /v2/me` → 12h httpOnly JWT. Cookie is `Secure`, `SameSite=None`, `Partitioned`, so the Sandbox iframe keeps it. `piUid` is never taken from the request body |
| **Money** | Amounts recomputed server-side from DB; Pi approve/complete only after ownership checks |
| **Jobs** | Funding reconcile · auto-approve · close expired · payouts · refunds · AI reports · streak decay |
| **Secrets** | `.env` gitignored; `prepare` installs a pre-commit hook; `npm run check-secrets` scans staged files |

---

## Ledger — the invariant that keeps Pi honest

```text
                    ┌────────── FUND ──────────┐
                    │                          │
                    ▼                          ▼
              escrow pool                 platform FEE (10%)
                    │
        ┌───────────┼───────────┐
        ▼           ▼           ▼
      HOLD  →     PAY      →  REFUND
   (negative     (tester)    (unused)
    as paid)
```

```ts
// shared/src/ledger.ts — must hold after every movement
funded === held + paid + refunded + fee
```

Admin surfaces quests that break the identity. Do not hand-edit one side of a pair — see `RUNBOOK.md`.

---

## Reputation loop

```text
reputation ≈ approved − 2×rejected + developerRatingAvg×5
level      → 1 up to 0.5 Pi · 2 up to 2 Pi · 3 no cap
streak     → +1 day with an approval on the next UTC day; clears after a missed day
```

---

## Local probe (engineers)

1. Copy names from `.env.example` into `piprobe/.env`. Never commit that file. Prisma connects with `DIRECT_URL` (Supabase session pooler, `*.pooler.supabase.com`, port `5432`). `DATABASE_URL` must be set; the same URL is fine.
2. `npx prisma migrate deploy --schema backend/prisma/schema.prisma`
3. `npm run dev` → UI `http://localhost:3000`, API port `4000`. Next proxies `/api` and forwards `Set-Cookie`.
4. Sandbox development URL stays `http://localhost:3000`. `NEXT_PUBLIC_PI_SANDBOX=true`. Open the [Pi Sandbox](https://sandbox.minepi.com/mobile-app-ui/app/piprobe-kjvv), sign in, and create a draft.
5. Real Pi needs a Production app, `PI_MAINNET_API_KEY`, `PI_MAINNET_WALLET_SEED`, and `NEXT_PUBLIC_PI_SANDBOX=false` in Pi Browser. Confirm the tx on the Mainnet blockexplorer.

Frontend host: set `API_PROXY_TARGET` to the API origin. `frontend/public/validation-key.txt` is what Pi fetches at `/validation-key.txt`. `APP_BASE_URL` is the `https://` frontend origin. The API process stays running; the 15-minute job stops if the process sleeps.

```bash
npm test            # fee, ledger, reputation, quality flags, secret scanner
npm run check-secrets
```

Operational stuck-states (funding, payout, bad AI report): **`RUNBOOK.md`**.  
Product / security build arc: **`mplan.md`**.

---

## Safety net

| Control | Detail |
| --- | --- |
| Idempotent payments | Unique `paymentId` / `submissionId` / `questId` where double-create would hurt |
| Escrow honesty | Ledger identity + admin integrity view |
| Quality gate | Short / duplicate submissions stored as `FLAGGED`; never auto-approved |
| Secret hygiene | Blocks seed-like `S…` and key prefixes in staged files; `.env` / `.env.*` ignored except `.env.example` |
| Compliance pages | `/privacy` · `/terms` — custody of Pi during a quest is described there |

A Staging app is not a Production app. Mainnet payments use the Production key and wallet seed. The Sandbox key is not a fallback.


## Repo map

```text
piprobe/
├── frontend/          Next.js App Router · Pi SDK · quest UI · scorecards
├── backend/           Fastify · Prisma · Pi U2A/A2U · jobs · AI reports
├── shared/            Money · ledger · reputation · domain types
├── scripts/           check-secrets · install-hook
├── RUNBOOK.md         Payments stuck? Start here
└── mplan.md           Full build + security checklist
```


## License & marks

Source shared with unaffiliated developers for Pi Network use follows **[PiOS](https://github.com/pi-apps/PiOS)** (see `LICENSE`). Hosted service use for Pioneers is under `/terms` and `/privacy`.

Pi Network marks belong to their owners. PiProbe is an independent app.

---

<p align="center">
  <em>Touch the tile. Read the signal. Pay the Pioneer.</em><br />
</p>
