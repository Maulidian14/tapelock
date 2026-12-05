# TapeLock — milestone escrow gated by a taped-out circuit

> OKX X Layer TapeOut Accelerate hackathon (16 Oct – 7 Dec 2026) — solo entry.
> Submit deadline: **7 Dec 2026 23:59 UTC (8 Dec 06:59 WIB)**. Status: **M4
> COMPLETE (5 Dec 2026)** — tape-out + Guardian/Escrow deployed on mainnet
> (circuit ID 1, eval 8/8 MAJ); submission form:
> https://docs.google.com/forms/d/e/1FAIpQLScyVnDmyzxRyBxszLUWbwV5kVbpmZJ3JS6oyOxqjALRvhR1kg/viewform

## Deployment (X Layer mainnet, chain 196)

- TapeOut factory (reference):
  `0x1f09daefa827f02cbb40967cc91b259763760761` — ERC-1967 proxy, still
  upgradeable (3/5 multisig); implementation
  `0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a` (verified live 5 Dec 2026).
  Create via `createCPU(name, symbol, story, supply, mintPrice)`;
  release decisions via `eval(uint256 id, bytes inputs)` — inputs bit-packed
  little-endian (bit0 = client, bit1 = freelancer, bit2 = arbiter).
- Processor contract address:
  `0x1a8E0b1faB1C26a858566b16547360d3D7852263` (circuits contract; transistors
  `0xF0Ae9Bc0E3deBe4bEf7541c0c47D5f8f0DB3791c`).
- Circuit ID (2-of-3 majority, 8 NAND): **1** — 8/8 MAJ vectors verified
  on-chain (eval 0x00–0x07 → 0 0 0 1 0 1 1 1).
- `TapeLockGuardian`: `0x2B26dDDD0e70Dd008cEe7C871432078bEE585648` ·
  `TapeLockEscrow`: `0x76a403B7982146166d790bc9E719cfD209EaFf87`.
- Live demo: https://tapelock.vercel.app (env mainnet wired in M4; new Vercel project from GitHub repo, 5 Dec).
- Demo video (≤3 min): *recording 7 Dec (M5).*

## The problem

Freelancers and clients fight over milestone payments. Classic escrow fixes
trust but the release rule is a black box: a multisig, a platform's
discretion, or an `if` statement in a contract that only the deployer
understands. The party holding the funds can always change their mind about
what "done" means.

## The product

**TapeLock** is a milestone escrow where the release decision is not code —
it is a **digital logic circuit taped out on X Layer via the TapeOut
protocol**. A 2-of-3 approval circuit (client, freelancer, arbiter) is
etched on-chain as a Circuit NFT on a TapeLock processor created through the
official TapeOut factory. The escrow contract asks the processor to evaluate
the circuit; funds release **only when the circuit outputs 1**.

- Client deposits OKB (USDT on X Layer as a stretch) into an escrow.
- Client, freelancer and arbiter each approve on-chain (one bit each).
- `release()` calls `processor.eval(circuitId, approvalBits)`.
  Output `1` → funds move. Output `0` → revert with diagnostic bits.
- The rule is public, immutable and auditable by anyone — it cannot be
  reworded after the money is in.

## Why a circuit, not an if-statement

This is the same pattern ViperX proved on X Layer mainnet: risk limits
built into NAND netlists, evaluated by the TapeOut processor, gating a vault
(`CircuitRiskRejected` on failure). TapeLock applies the pattern to a
consumer problem instead of trading: the spending policy is hardware-style
logic, not deployer-controlled code.

## Stack

- **Chain:** OKX X Layer mainnet (chain ID 196). Testnet (1952) for early
  contract tests where possible — note: the TapeOut factory lives on mainnet.
- **Circuits:** TapeOut protocol — 2-of-3 majority gate, 6 two-input NAND gates of logic (8 in the taped-out netlist, incl. 2 output buffers; see `circuits/2of3-majority.md`). Processor created via the
  official factory `0x1f09daefa827f02cbb40967cc91b259763760761` (verified
  live via public RPC, 2 Dec 2026).
- **Contracts:** Solidity + Foundry (`contracts/`). Guardian pattern:
  `TapeLockGuardian` wraps `processor.eval`; `TapeLockEscrow` holds funds.
- **Frontend:** Vite + React + TypeScript + viem, static build → Vercel
  (primary) and a DeWEB TAP-10 package (stretch).
- **Demo video:** ≤ 3 min, real on-chain flow (see `docs/PLAN.md`).

## Repo layout

```
tapelock/
├── README.md                  # this file
├── docs/
│   ├── DESIGN.md              # full design: users, revenue, architecture
│   └── PLAN.md                # milestones M0–M5 + schedule + risks
├── circuits/
│   └── 2of3-majority.md       # truth table + NAND netlist derivation
├── contracts/
│   ├── README.md
│   └── src/
│       ├── TapeLockEscrow.sol   # DRAFT — pending M1 processor ABI check
│       ├── TapeLockGuardian.sol # DRAFT
│       └── ITapeOutProcessor.sol# DRAFT — exact eval() signature TBD in M1
└── app/                       # Vite + React frontend (scaffold)
```

## Status (2 Dec 2026, M0)

- [x] Official rules re-read live (web3.okx.com/xlayer/build-x-series)
- [x] TapeOut factory verified live on X Layer mainnet (chain 196)
- [x] ViperX guardian pattern studied (public docs) — circuit-gated vault works
- [x] Design + repo scaffold (this commit)
- [ ] M1: processor ABI + NAND cost + ViperX repo audit (3 Dec)
- [ ] M2: contracts + local tests (4 Dec)
- [ ] M3: frontend (5–6 Dec, light on 5 Dec — StockScout submit day)
- [ ] M4: deploy + tape out the real 2-of-3 circuit (6 Dec, user self-sign)
- [ ] M5: demo video + submission (7 Dec)

**No mainnet transaction is made by the agent.** Deploy + tape-out are
user self-sign steps, after the user approves the (small) OKB/NAND cost
established in M1. No final submit without the user's approval.

## Links

- Rules: https://web3.okx.com/xlayer/build-x-series
- TapeOut: https://tapeout.net/ · Explorer: https://tapeoutscan.io/
- TapeKit (DeWEB browser kernel): https://github.com/TapeOutProtocol/TapeKit
- X Layer explorer: https://www.oklink.com/xlayer
- Reference pattern: https://docs.viperx.site/security/tapeout-guardian
