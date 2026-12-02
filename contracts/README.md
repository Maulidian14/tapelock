# Contracts

> Status: DRAFT scaffold (M0). The Solidity below is a design sketch, not
> compiled or tested code. It is written after M1 confirms the real
> TapeOut processor ABI — the `eval()` signature in
> `ITapeOutProcessor.sol` is **unverified** and must be replaced with the
> exact interface from the ViperX reference implementation / TapeOut TAPs
> before M2 starts.

## Files

- `src/ITapeOutProcessor.sol` — processor interface (TBD-M1).
- `src/TapeLockGuardian.sol` — wraps `processor.eval` for the 2-of-3 circuit.
- `src/TapeLockEscrow.sol` — escrow lifecycle; release is gated by the guardian.

## Toolchain (planned, M2)

Foundry (`forge`). Local tests use a mock processor implementing the same
interface; the real processor address + circuit ID are wired in at deploy
time (M4).

## Deploy targets

- X Layer testnet (chain 1952) — contract logic tests where possible.
  Note: the TapeOut factory is mainnet-only, so circuit evaluation
  against the real processor happens on mainnet (chain 196).
- X Layer mainnet (chain 196) — real deploy + real circuit tape-out,
  user self-sign only.
