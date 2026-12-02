# TapeLock frontend (scaffold — M0)

Vite + React + TypeScript + viem. Static build, deployed to Vercel
(primary access link for the submission) and packaged for DeWEB TAP-10
as a stretch goal.

Pages (M3):
- Create escrow (client, freelancer, arbiter, amount OKB, deadline, title)
- Escrow list + detail (funding state, approval bits, deadline)
- Approve (one click per party, via injected wallet — OKX Wallet / MetaMask)
- Release (calls the escrow; shows the circuit evaluation result)
- Status: reads `processor.eval` results + escrow state from X Layer RPC

Chain: X Layer mainnet (196) for the real flow; testnet (1952) for
contract-logic checks where the TapeOut factory is not needed.
