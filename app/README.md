# TapeLock frontend (M3 — done 3 Dec 2026)

Vite + React + TypeScript + viem. Static build, deployed to Vercel
(primary access link for the submission) and packaged for DeWEB TAP-10
as a stretch goal (not M3).

## Status

- M3 complete: Create / Fund + Approve / Release + circuit panel /
  Status, wallet connect (OKX Wallet first, MetaMask fallback).
- `npm run build` green (tsc + vite). `forge test` 27/27 still green.
- Full journey proven against local Anvil (`scripts/journey-anvil.mjs`,
  27/27 checks): create → fund 0.01 → approve ×2 → release SUCCESS
  (freelancer +0.0099, fee +0.0001 exact) AND 1-of-3 → release reverts
  `CircuitApprovalRejected(1)`, funds unmoved; refund after deadline
  returns 0.01. Log:
  `~/workspace/goals/okx-x-layer-tapeout-hackathon-build/hidden_files/m3-anvil-journey.log`
- Vercel preview (temporary, anonymous — claim it to keep it live):
  https://flying-mandolin-l62uedo.tmp.now
  The preview has NO contract addresses yet (M4 deploys to mainnet), so
  it shows the config notice + the interactive 6-NAND circuit explorer.
  The full on-chain journey is proven by the Anvil log, not by this URL.

## Config (no code changes needed for M4)

All chain/contract values come from env vars, baked in at BUILD time:

| Var | Anvil (local) | X Layer mainnet (M4) |
|---|---|---|
| `VITE_RPC_URL` | http://127.0.0.1:8545 | https://rpc.xlayer.tech |
| `VITE_CHAIN_ID` | 31337 | 196 |
| `VITE_ESCROW_ADDRESS` | (deploy output) | (M4 deploy) |
| `VITE_GUARDIAN_ADDRESS` | (deploy output) | (M4 deploy) |
| `VITE_PROCESSOR_ADDRESS` | mock processor | real processor |
| `VITE_CIRCUIT_ID` | 0 | (taped-out circuit id) |

Copy `.env.example` to `.env` for local dev. NEVER commit `.env`.

## Run locally (against Anvil)

```bash
# 1. start Anvil + deploy M2 contracts
anvil --port 8545
cd contracts && forge script script/Deploy.s.sol \
  --rpc-url http://127.0.0.1:8545 \
  --private-key <anvil-account-0-key> --broadcast
# 2. note the addresses in deployments/anvil.json
# 3. frontend
cd app && npm install
cp .env.example .env   # fill in the Anvil addresses
npm run dev            # http://localhost:5173
```

## Vercel deploy — LESSON (3 Dec)

`vercel deploy --build-env KEY=VALUE` is SILENTLY IGNORED for
anonymous `--temporary` deploys (the build runs locally and the flag
never reaches Vite — the first deploy shipped the localhost default).
Pass env vars in the SHELL instead:

```bash
VITE_RPC_URL=https://rpc.xlayer.tech VITE_CHAIN_ID=196 \
  npx -y vercel@latest deploy --temporary --yes
```

Verify the served bundle, don't trust the deploy output: the JS bundle
hash must change and `curl` of it must contain the expected RPC URL
and zero `127.0.0.1`. The claim link printed by the deploy (expires
with the deployment) is for the USER to claim via browser login —
never share it publicly.

## Pages (M3)

- Create escrow (client, freelancer, arbiter, amount OKB, deadline, title)
- Escrow list + detail (funding state, approval bits, deadline)
- Approve (one click per party, via injected wallet — OKX Wallet / MetaMask)
- Release (calls the escrow; shows the circuit evaluation result)
- Status: reads `processor.eval` results + escrow state from X Layer RPC

Chain: X Layer mainnet (196) for the real flow; testnet (1952) for
contract-logic checks where the TapeOut factory is not needed.
