# TapeLock — design

> Status: DRAFT for user approval (M0, 2 Dec 2026). Nothing here is final
> until the user approves the concept; the build proceeds module by module
> after that. Items marked **TBD-M1** are verified during the M1 research
> step (3 Dec) before any contract is written.

## 1. Problem & users

Freelance milestone payments in Indonesia (and globally) run on trust:
DP upfront → work → "nanti saya bayar" → chasing. Existing escrow
(platforms, multisig) hides the release rule behind an intermediary or a
contract only the deployer can read. When the rule is disputed, the party
holding the funds wins the argument.

**Target users**
- Primary: freelance clients + workers doing fixed-price milestone work
  (design, video editing, code, writing) — the user's own network and the
  Indonesian creator economy.
- Secondary: small agencies paying contractors per milestone; DAOs paying
  contributors per deliverable.

**Why they would pay & keep using it:** a 1% release fee beats escrow
platforms (typically 5–10%+) and beats the cost of one unpaid invoice.
The release rule is a public circuit anyone can read — no platform can
reword "done" after the money is in. On X Layer, gas per action is cents.

## 2. Product — one sentence

Milestone escrow on X Layer where the release decision is a **taped-out
2-of-3 approval circuit**: funds move only when at least two of
{client, freelancer, arbiter} approve, as computed by on-chain NAND logic.

## 3. User journey

1. **Create** — client sets freelancer, arbiter, amount (OKB), milestone
   title, deadline. Escrow contract deployed / escrow record created.
2. **Fund** — client deposits OKB into the escrow (visible on-chain).
3. **Work** — freelancer delivers off-chain (link/file hash recorded).
4. **Approve** — each of the three parties calls `approve()` (one bit
   each). Anyone can read the current bits on-chain.
5. **Release** — anyone calls `release()`. The guardian asks the TapeOut
   processor to evaluate the 2-of-3 circuit on the approval bits.
   Output `1` → funds go to the freelancer (minus 1% fee). Output `0` →
   revert `CircuitApprovalRejected(bits)` — no funds move, diagnostic
   bits say which approvals are missing.
6. **Refund** — if the deadline passes unreleased, the client can
   `refund()` (arbiter can also trigger a split in a later version;
   out of scope for the hackathon).

## 4. Architecture

```
                ┌──────────────────────────────┐
  Frontend      │ Vite + React + viem (static) │
  (Vercel +     │ create / fund / approve /    │──► X Layer RPC
   DeWEB*)      │ release / status             │
                └──────────────────────────────┘
                              │ eth_call / tx
                ┌──────────────────────────────┐
  TapeLockEscrow│ holds funds, milestone state │
  (X Layer 196) │ release() ──► guardian.eval()│
                └──────────────┬───────────────┘
                               │
                ┌──────────────▼───────────────┐
  TapeLockGuardian             │ processor.eval(circuitId, bits)
                └──────────────┬───────────────┘
                               │
                ┌──────────────▼───────────────┐
  TapeOut processor (via official factory)
  0x1f09daefa827f02cbb40967cc91b259763760761
  Circuit: 2-of-3 majority, ~6 NAND gates
  (Circuit NFT, processor "TapeLock Guardian")
                └──────────────────────────────┘
```

*DeWEB TAP-10 package is a stretch goal (ViperX's own DeWEB package is
built but not yet published — publishing is non-trivial, so it is not on
the critical path; the Vercel deployment is the access link for submission).

**Why this satisfies the rules**
- Uses TapeOut circuits + contracts + on-chain data on X Layer (core
  requirement). Processor contract address + circuit ID are submitted.
- Interfaces may run off-circuit (FAQ) — only the release decision is
  on-circuit, which is exactly the design.
- Existing processors/circuits may be reused (FAQ) — we create our own
  processor via the factory (same as ViperX), which is the stronger form.

## 5. The circuit — 2-of-3 majority

Full derivation in `circuits/2of3-majority.md`. Summary:

- Inputs: `a` = client bit, `b` = freelancer bit, `c` = arbiter bit.
- Function: `MAJ(a,b,c) = ab + bc + ca` — output 1 iff ≥ 2 inputs are 1.
- NAND-only: 6 two-input NAND gates (4 if the canvas supports 3-input
  NAND). For comparison, ViperX's 16-bit comparators use 37–42 gates.
- Verification: all 8 input combinations enumerated (truth table in the
  circuits doc); the same 8 cases are replayed against `processor.eval`
  on mainnet after tape-out.

## 6. Contracts (draft — see `contracts/`)

- `TapeLockGuardian.sol` — holds processor address + circuit ID; exposes
  `evaluate(bytes3 bits) returns (bool)`; reverts with diagnostic bits.
- `TapeLockEscrow.sol` — escrow lifecycle: create / fund / approve /
  release / refund-after-deadline; 1% fee on release.
- `ITapeOutProcessor.sol` — **TBD-M1**: exact `eval()` signature taken
  from the ViperX reference implementation + TapeOut TAPs, verified by a
  read call against the live factory before any write.

## 7. Judging-criteria mapping

| Criterion | How TapeLock answers it |
|---|---|
| User Value & Commercial Potential | Real freelancer payment pain; 1% fee; huge addressable market; clear "why pay, why stay" |
| Innovation | Release decided by taped-out logic, not an if-statement; first escrow (to our knowledge) gated by a TapeOut circuit |
| Ecosystem Integration | Own processor via official factory; Circuit NFT; `processor.eval` on every release; DeWEB package (stretch) |
| Product Readiness & UX | Full journey works end-to-end on mainnet with real micro-amounts; no wallet jargon beyond connect → approve |
| Demo Video (≤3 min) | Problem → create escrow → 2 approvals → circuit eval → release; plus the failing 1-of-3 case reverting live |

## 8. Revenue model (for the submission form)

- 1% fee on released milestones, taken in the release transaction.
- Later (not in hackathon scope): arbiter marketplace fee, team/DAO plans,
  premium dispute flow. The submission states the model + that revenue is
  not yet generated (allowed by the FAQ).

## 9. Alternatives considered (and why not)

- **TapeSafe (circuit-gated personal vault: daily limit + cooldown)** —
  closest to ViperX's already-shipped risk circuits; weaker innovation
  story, and a vault is a harder sell to non-traders.
- **TapePoll (circuit-counted community voting)** — tally via adder
  circuit is neat, but commercial potential is thin (free polls exist).
- **PoD circuit marketplace / dev tool** — eligible, but competes with
  tapeout.net's own canvas and scores lower on user value.

TapeLock was chosen because it is the smallest circuit that solves the
most commercial problem, and its demo is a story anyone understands in
30 seconds.

## 10. Risks & fallbacks

| Risk | Mitigation / fallback |
|---|---|
| `processor.eval` signature differs from ViperX's | M1 verifies by reading the live factory + ViperX repo audit before writing contracts; contract code adapts to the real ABI |
| Tape-out cost (NAND + gas) higher than expected | M1 prices it; if prohibitive, fallback is to evaluate via an existing public processor/circuit (allowed by FAQ) — design still holds, circuit differs |
| Factory is mainnet-only (no testnet) | Contract logic is tested locally with a mock processor (Foundry); the real circuit is taped out once, on mainnet, by user self-sign |
| 6 Dec crunch (ETHGlobal submit due 7 Dec 00:00 WIB) | Sequence: ETHGlobal submit first, OKX deploy after; demo video morning 7 Dec; submission evening 7 Dec WIB (buffer ~12h before 06:59 WIB deadline) |
| Shortlist → offline Demo Day | Location/date TBD; travel is a later user decision, not a build blocker |

## 11. Decisions needed from the user

1. **Approve the TapeLock concept** (or pick an alternative from §9).
2. **Mainnet spend:** small OKB for gas + NAND tokens to create the
   processor and tape out the ~6-gate circuit. Exact amount from M1
   (3 Dec). Agent never transacts — user self-signs.
3. **Escrow asset:** native OKB first (simplest). USDT on X Layer as a
   stretch — confirm if wanted.
4. **Name:** "TapeLock" (proposed; confirm no objection).
5. **Demo Day:** if shortlisted, offline attendance is a later call.
