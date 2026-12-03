/**
 * JS mirror of the 2-of-3 majority circuit — circuits/2of3-majority.md.
 * DISPLAY ONLY: the on-chain `guardian.evaluate()` result is the
 * authority; this mirror exists so the UI can show every gate's value
 * and prove the mirror matches the chain (both must agree).
 *
 *   MAJ(a,b,c) = ab + bc + ca   (1 iff at least two inputs are 1)
 *
 * NAND-only netlist (6 two-input NAND gates):
 *   n1 = NAND(a, b)   ; NOT(ab)
 *   n2 = NAND(b, c)   ; NOT(bc)
 *   n3 = NAND(c, a)   ; NOT(ca)
 *   q  = NAND(n1, n2)
 *   r  = NAND(q, q)   ; = n1·n2
 *   out = NAND(r, n3) ; = NOT(n1·n2·n3) = MAJ
 */

export type Bits = { a: boolean; b: boolean; c: boolean };

export type GateTrace = {
  n1: boolean;
  n2: boolean;
  n3: boolean;
  q: boolean;
  r: boolean;
  out: boolean;
};

const nand = (x: boolean, y: boolean): boolean => !(x && y);

/** Gate-by-gate trace of the 6-NAND netlist for the given input bits. */
export function traceCircuit(bits: Bits): GateTrace {
  const n1 = nand(bits.a, bits.b);
  const n2 = nand(bits.b, bits.c);
  const n3 = nand(bits.c, bits.a);
  const q = nand(n1, n2);
  const r = nand(q, q);
  const out = nand(r, n3);
  return { n1, n2, n3, q, r, out };
}

/** Majority function, straight from the definition (cross-check). */
export function majority(bits: Bits): boolean {
  const n = (bits.a ? 1 : 0) + (bits.b ? 1 : 0) + (bits.c ? 1 : 0);
  return n >= 2;
}

/** Approval bits (bit0 client, bit1 freelancer, bit2 arbiter) → {a,b,c}. */
export function bitsFromApprovals(approvals: number): Bits {
  return {
    a: ((approvals >> 0) & 1) === 1,
    b: ((approvals >> 1) & 1) === 1,
    c: ((approvals >> 2) & 1) === 1,
  };
}

/** The 8-row truth table (same as circuits/2of3-majority.md). */
export const TRUTH_TABLE: Array<Bits & { out: boolean }> = [
  { a: false, b: false, c: false, out: false },
  { a: false, b: false, c: true, out: false },
  { a: false, b: true, c: false, out: false },
  { a: false, b: true, c: true, out: true },
  { a: true, b: false, c: false, out: false },
  { a: true, b: false, c: true, out: true },
  { a: true, b: true, c: false, out: true },
  { a: true, b: true, c: true, out: true },
];

export function bitsLabel(bits: Bits): string {
  return `${bits.a ? 1 : 0}${bits.b ? 1 : 0}${bits.c ? 1 : 0}`;
}
