# Contracts

> Status: M2 DONE (3 Dec 2026) — compiled with solc 0.8.24, `forge test`
> 27/27 green (log:
> `~/workspace/goals/okx-x-layer-tapeout-hackathon-build/hidden_files/m2-forge-test.log`).
> The processor is still the MOCK (see below); the real `eval()` ABI is
> confirmed in M4 before any mainnet use.

## Files

- `src/ITapeOutProcessor.sol` — minimal processor interface (`eval`
  takes circuit ID + little-endian input bytes, returns output bytes).
  Deliberately the smallest possible surface: swapping in the real ABI
  in M4 touches this file + the guardian's encoding, no test changes.
- `src/MockTapeOutProcessor.sol` — local test double. Computes MAJ(a,b,c)
  gate by gate through the SAME 6-NAND netlist as
  `circuits/2of3-majority.md` (no popcount shortcut), so the suite
  exercises the guardian exactly as the real processor will.
- `src/TapeLockGuardian.sol` — wraps `processor.eval` for the 2-of-3
  circuit; masks approval bits to the low 3 bits; reverts
  `CircuitApprovalRejected(bits)` when the circuit says no.
- `src/TapeLockEscrow.sol` — escrow lifecycle (create / fund / approve /
  release / refund-after-deadline); 1% fee on release; amount-neutral
  (any value, incl. the approved 0.01 OKB demo nominal); reentrancy
  guard + checks-effects-interactions; three parties must be distinct.
- `test/TapeLock.t.sol` — 27 tests: all 8 circuit vectors, release
  success (2-of-3 ×3 + 3-of-3 + callable-by-anyone), release revert
  (1-of-3 ×3 + 0-of-3, funds untouched, retry still works), fee exact /
  rounding / zero-fee tiny amounts, access + state protections.

## Toolchain

Foundry (`forge` 1.10.1). Install the test lib, then run:

```bash
cd contracts
forge install   # fetches forge-std (lib/ is gitignored)
forge test      # expect: 27 passed, 0 failed
```

## Deploy targets

- X Layer testnet (chain 1952) — contract logic tests where possible.
  Note: the TapeOut factory is mainnet-only, so circuit evaluation
  against the real processor happens on mainnet (chain 196).
- X Layer mainnet (chain 196) — real deploy + real circuit tape-out,
  user self-sign only.
