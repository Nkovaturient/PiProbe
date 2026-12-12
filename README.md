<p align="center">
  <img src="frontend/public/logo.jpg" alt="PiProbe" width="420" />
</p>

<h1 align="center">PiProbe</h1>

<p align="center">
  <strong>Paid testing quests for Pi apps.</strong><br />
  Developers escrow Pi. Pioneers probe. Approvals pay out. Closed quests become a public health score.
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
> — PiProbe non‑negotiables · aligned with [Pi Platform docs](https://developers.minepi.com/docs)

---

## Signal strip

| Probe | What it means |
| --- | --- |
| **Quest escrow** | Developer funds `slots × reward × 1.10` (10% platform fee inside the quote) |
| **Pioneer submissions** | Structured findings; duplicates and thin reports are `FLAGGED`, still stored |
| **72h silence rule** | Unreviewed `PENDING` work auto-approves so testers are not stranded |
| **A2U payouts** | Row first, then Pi create → submit → complete — unique `submissionId` blocks double-pay |
| **AI scorecard** | Closed quest → OpenRouter free pool → themes + rolling `App.healthScore` |
| **Ledger law** | After every move: `funded = held + paid + refunded + fee` |

---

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
| **Developer** | Register an app, post a quest, fund with **User-to-App** Pi, review submissions |
| **Tester (Pioneer)** | Sign in via Pi SDK, claim a slot, submit findings, earn Pi + reputation / streak / level |
| **Platform** | Escrow, fee, reconciliation jobs, payouts, refunds, AI reports, admin integrity view |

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

Incomplete payments are recovered on login (`onIncompletePaymentFound`) and by the 15‑minute job — never by “the browser said OK.”

---

## System design

Monorepo: `frontend` (Next.js) · `backend` (Node/Express) · `shared` (money, ledger, reputation, types).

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
    API[Express :4000]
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
| **Session** | Client access token → `GET /v2/me` → short httpOnly JWT; `piUid` is never trusted from the body alone |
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
level      → gates higher-paying quests
streak     → +1 day with ≥1 approved submission; decays if idle
```

That loop is the daily return hook — not a vanity counter.

---

## Local probe (engineers)

1. Copy names from `.env.example` into a local `.env` you never commit.  
   Create `PI_NETWORK_API_KEY` in [Pi Developers → Settings](https://developers.minepi.com/docs). Finish [wallet setup](https://developers.minepi.com/docs) before any A2U test.
2. `npx prisma migrate deploy --schema backend/prisma/schema.prisma`
3. `npm run dev` → web `http://localhost:3000`, API `127.0.0.1:4000` (Next proxies `/api`)
4. Open the app from the [Pi Sandbox](https://sandbox.minepi.com/mobile-app-ui/app/piprobe-kjvv), sign in, fund → submit → approve, then confirm on Testnet blockexplorer.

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

Staging apps are for Sandbox. Listing on Mainnet needs a **separate** Production app — credentials are never reused across networks.

---

## Repo map

```text
piprobe/
├── frontend/          Next.js App Router · Pi SDK · quest UI · scorecards
├── backend/           Express · Prisma · Pi U2A/A2U · jobs · AI reports
├── shared/            Money · ledger · reputation · domain types
├── scripts/           check-secrets · install-hook
├── RUNBOOK.md         Payments stuck? Start here
└── mplan.md           Full build + security checklist
```

---

## License & marks

Source shared with unaffiliated developers for Pi Network use follows **[PiOS](https://github.com/pi-apps/PiOS)** (see `LICENSE`). Hosted service use for Pioneers is under `/terms` and `/privacy`.

Pi Network marks belong to their owners. PiProbe is an independent app.

---

<p align="center">
  <em>Touch the tile. Read the signal. Pay the Pioneer.</em><br />
  <a href="https://developers.minepi.com/docs">developers.minepi.com/docs</a>
  ·
  <a href="https://sandbox.minepi.com/mobile-app-ui/app/piprobe-kjvv">Sandbox</a>
</p>
