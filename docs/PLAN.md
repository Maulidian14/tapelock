# TapeLock — build plan (M0–M5)

> Dates in WIB unless noted. Hard deadline: **7 Dec 2026 23:59 UTC =
> 8 Dec 06:59 WIB** (provisional per official page; re-checked live
> 2 Dec 2026 08:58 WIB). Target: submit evening **7 Dec WIB** (~12 h buffer).

## Milestones

| # | What | When | Done when |
|---|---|---|---|
| M0 | Kickoff: rules re-read, factory verified live, concept chosen, repo + design | 2 Dec (today) | This run |
| M1 | Research: processor ABI (`eval` signature), NAND cost, ViperX repo audit, tape-out steps | 3 Dec | ABI + cost written in DESIGN.md; go/no-go on mainnet tape-out |
| M2 | Contracts: guardian + escrow, Foundry tests incl. all 8 circuit vectors (mock processor) | 4 Dec | `forge test` green, incl. release-revert case |
| M3 | Frontend: create / fund / approve / release / status; static build on Vercel | 5–6 Dec (light 5 Dec) — **STARTED EARLY 3 Dec 2026 by user order** | Full journey works against deployed contracts |
| M3 status (3 Dec, done same day): Vite + React + viem app in `app/` — 4 modules (Create / Fund+Approve / Release+circuit panel / Status), wallet connect OKX Wallet first + MetaMask fallback, addresses + RPC configurable via `VITE_*` env vars (no code change for M4). `npm run build` green; `forge test` 27/27 still green. Anvil journey 27/27 checks green (`hidden_files/m3-anvil-journey.log`): create → fund 0.01 → approve ×2 → release SUCCESS (freelancer +0.0099, fee +0.0001 exact) AND 1-of-3 → `CircuitApprovalRejected(1)`, funds unmoved; refund after deadline returns 0.01; all 8 `evaluate()` vectors match the JS 6-NAND mirror. Vercel preview (temporary, anonymous): https://flying-mandolin-l62uedo.tmp.now — no contract addresses yet (M4), shows config notice + working circuit explorer; claim link held by parent (do NOT share publicly). LESSON: `vercel deploy --build-env` is silently ignored for anonymous deploys — pass env vars in the shell (see `app/README.md`). |
| M4 | Deploy contracts + tape out the real 2-of-3 circuit on X Layer mainnet; verify all 8 vectors via `processor.eval` | 6 Dec | Live processor + circuit ID + eval proof recorded |
| M5 | Demo video (≤3 min) + submission write-up + submit | 7 Dec | Submitted via official form; user approved the submit |

## Schedule vs the other December work — honest assessment

| Date | Other commitments | OKX work | Verdict |
|---|---|---|---|
| 2 Dec | StockScout demo recording 08:00 (user); OKX kickoff 09:00 | M0 (this run) | OK — agent work, no user time needed beyond design approval |
| 3 Dec | ETHGlobal hacking starts 00:00 WIB (GATEKEEP angle work) | M1 research | OK — M1 is agent research, parallel-safe |
| 4 Dec | ETHGlobal build continues | M2 contracts | OK |
| 5 Dec | **StockScout SUBMIT** (priority #1) | M3 light (scaffold only) | OK — no heavy OKX work this day |
| 6 Dec | ETHGlobal submit due **7 Dec 00:00 WIB** | M3 finish + M4 deploy | **CRUNCH** — sequence: ETHGlobal submit first, OKX deploy after |
| 7 Dec | — | M5 video + submit | OK — video AM, submit evening WIB |
| 8 Dec 06:59 | OKX deadline | buffer | ~12 h buffer if we submit evening 7 Dec WIB |

**Overall: REALISTIC but tight, with zero slack for a second idea or
scope creep.** The concept is deliberately the smallest circuit that
solves a real problem, and the frontend reuses the proven StockScout
pattern (static build + Vercel). The single crunch point is the evening
of 6 Dec (ETHGlobal submit, then OKX deploy).

**Correction to the kickoff brief:** it lists "HSK Chain submit 3 Des
11:00 WIB" as a clash. **HSK was already SKIPPED by user decision on
28 Nov 2026 21:23 WIB** — there is no HSK work and no clash.

## Demo video outline (≤ 3 min, M5)

1. (0:00–0:25) Problem: freelancer milestone trust, in one story.
2. (0:25–1:15) Create + fund an escrow on X Layer (real tx, real OKB).
3. (1:15–2:00) Two approvals on-chain; show the circuit eval
   (`processor.eval` → 1) and the release.
4. (2:00–2:30) The failing case: 1-of-3 → `CircuitApprovalRejected`,
   no funds move.
5. (2:30–3:00) Users + business model (1% fee) + what TapeOut does here.

## Proof-of-work evidence (per the user's December rule)

- Live RPC verification of the factory (done 2 Dec, M0 — see run log).
- All 8 circuit vectors replayed against `processor.eval` on mainnet
  (M4) — recorded with tx/link.
- Foundry test log (M2), deployed contract addresses (M4), real demo
  recording (M5). No plain-text claims without artifacts.

## Agent rules for this build

- No mainnet transaction by the agent, ever. Deploy + tape-out are
  user self-sign steps (same rule as StockScout).
- No final submit without explicit user approval.
- Reference code (ViperX) is audited before any of it is used in the
  entry — per the user's 27 Nov rule on GitHub reference code.
- Max scope discipline: OKB-only escrow first; USDT + DeWEB are
  stretches, cut without discussion if 6 Dec slips.
