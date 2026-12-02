# 2-of-3 majority circuit — TapeLock release gate

> Inputs: `a` = client approval bit, `b` = freelancer approval bit,
> `c` = arbiter approval bit. Output `1` releases the escrow.

## Function

```
MAJ(a, b, c) = ab + bc + ca        (1 iff at least two inputs are 1)
```

## Truth table

| a | b | c | ab | bc | ca | MAJ |
|---|---|---|----|----|----|-----|
| 0 | 0 | 0 | 0  | 0  | 0  | 0   |
| 0 | 0 | 1 | 0  | 0  | 0  | 0   |
| 0 | 1 | 0 | 0  | 0  | 0  | 0   |
| 0 | 1 | 1 | 0  | 1  | 0  | 1   |
| 1 | 0 | 0 | 0  | 0  | 0  | 0   |
| 1 | 0 | 1 | 0  | 0  | 1  | 1   |
| 1 | 1 | 0 | 1  | 0  | 0  | 1   |
| 1 | 1 | 1 | 1  | 1  | 1  | 1   |

Release cases: `011`, `101`, `110`, `111`. Everything else reverts.

## NAND-only netlist (2-input NAND gates)

De Morgan: `MAJ = NOT( NOT(ab) · NOT(bc) · NOT(ca) )`.

```
n1 = NAND(a, b)        ; NOT(ab)
n2 = NAND(b, c)        ; NOT(bc)
n3 = NAND(c, a)        ; NOT(ca)
q  = NAND(n1, n2)
r  = NAND(q, q)        ; = n1·n2
out = NAND(r, n3)      ; = NOT(n1·n2·n3) = MAJ
```

**Total: 6 two-input NAND gates.** If the TapeOut canvas supports a
3-input NAND natively, `out = NAND3(n1, n2, n3)` and the total is **4
gates**. Either way the circuit is trivially cheap to tape out — compare
ViperX's 16-bit comparators at 37–42 gates each.

## Tape-out plan (M4)

1. Design the 6-gate netlist on the tapeout.net canvas (or generate it
   with a script in the ViperX `gen_comparator.py` style — TBD in M1).
2. Create the "TapeLock Guardian" processor through the official
   TapeOut factory on X Layer mainnet (chain 196).
3. Tape out the circuit → Circuit NFT + circuit ID.
4. Verify: call `processor.eval` for all 8 input combinations and
   compare against the truth table above; record the results as
   proof-of-work evidence.
5. Point `TapeLockGuardian` at the processor address + circuit ID.

## Test vectors (for the contract tests)

```
input bits (a,b,c)  -> expected eval output
000 -> 0
001 -> 0
010 -> 0
011 -> 1
100 -> 0
101 -> 1
110 -> 1
111 -> 1
```

Input encoding for `processor.eval` is little-endian per the ViperX
docs — the exact byte layout is confirmed in M1 against the live
processor interface before the guardian is written.
