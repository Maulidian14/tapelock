/**
 * CircuitPanel — the 2-of-3 majority circuit, gate by gate.
 * Left: the 6-NAND netlist trace computed in JS (display mirror).
 * Right: the on-chain `guardian.evaluate()` result (the authority).
 * Both must agree — a mismatch would be a red flag, never hidden.
 */
import { useEffect, useState } from 'react';
import {
  bitsFromApprovals,
  traceCircuit,
  bitsLabel,
  TRUTH_TABLE,
  type Bits,
} from '../circuit';
import { evaluateOnChain } from '../contracts';
import { config } from '../config';

function Bit({ v, label }: { v: boolean; label: string }) {
  return (
    <span className={`bit ${v ? 'on' : 'off'}`} title={label}>
      {v ? '1' : '0'}
    </span>
  );
}

export default function CircuitPanel({
  approvals,
  contractsLive,
}: {
  approvals: number;
  contractsLive: boolean;
}) {
  const bits: Bits = bitsFromApprovals(approvals);
  const trace = traceCircuit(bits);
  const [onChain, setOnChain] = useState<boolean | null>(null);
  const [onChainError, setOnChainError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setOnChain(null);
    setOnChainError(null);
    if (!contractsLive) return;
    evaluateOnChain(approvals)
      .then((r) => {
        if (!cancelled) setOnChain(r);
      })
      .catch((e) => {
        if (!cancelled) setOnChainError(String(e?.message ?? e));
      });
    return () => {
      cancelled = true;
    };
  }, [approvals, contractsLive]);

  const mirror = trace.out;
  const match = onChain === null ? null : onChain === mirror;

  return (
    <div className="circuit-panel">
      <h3>2-of-3 circuit — 6 NAND gates</h3>
      <p className="muted">
        Inputs: <b>a</b> client, <b>b</b> freelancer, <b>c</b> arbiter.
        Output 1 releases the escrow. Netlist:{' '}
        <code>n1=NAND(a,b) · n2=NAND(b,c) · n3=NAND(c,a) · q=NAND(n1,n2) · r=NAND(q,q) · out=NAND(r,n3)</code>
      </p>

      <div className="gates">
        <div className="gate-row">
          <span>inputs</span>
          <Bit v={bits.a} label="a — client" /> <Bit v={bits.b} label="b — freelancer" />{' '}
          <Bit v={bits.c} label="c — arbiter" />
          <code className="bits-label">{bitsLabel(bits)}</code>
        </div>
        <div className="gate-row">
          <span>n1 = NAND(a,b)</span> <Bit v={trace.n1} label="n1" />
          <span>n2 = NAND(b,c)</span> <Bit v={trace.n2} label="n2" />
          <span>n3 = NAND(c,a)</span> <Bit v={trace.n3} label="n3" />
        </div>
        <div className="gate-row">
          <span>q = NAND(n1,n2)</span> <Bit v={trace.q} label="q" />
          <span>r = NAND(q,q)</span> <Bit v={trace.r} label="r" />
        </div>
        <div className="gate-row out-row">
          <span>out = NAND(r,n3)</span> <Bit v={trace.out} label="out" />
          <strong>{mirror ? '→ RELEASE (1)' : '→ HOLD (0)'}</strong>
        </div>
      </div>

      <div className="chain-check">
        {contractsLive ? (
          onChainError ? (
            <span className="warn">on-chain evaluate() failed: {onChainError}</span>
          ) : onChain === null ? (
            <span className="muted">reading guardian.evaluate()…</span>
          ) : (
            <span className={match ? 'ok' : 'warn'}>
              on-chain evaluate() = {onChain ? '1' : '0'} · JS mirror = {mirror ? '1' : '0'} ·{' '}
              {match ? 'MATCH ✓ — mirror agrees with the circuit' : 'MISMATCH ⚠ — investigate before releasing'}
            </span>
          )
        ) : (
          <span className="muted">
            on-chain check unavailable — contracts not configured (see config). JS mirror above is the
            netlist only, not a release decision.
          </span>
        )}
        {config.processorAddress && (
          <div className="muted small">
            processor {config.processorAddress} · circuit #{config.circuitId.toString()}
          </div>
        )}
      </div>

      <details className="truth">
        <summary>Truth table — all 8 input combinations</summary>
        <table>
          <thead>
            <tr>
              <th>a</th>
              <th>b</th>
              <th>c</th>
              <th>MAJ</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {TRUTH_TABLE.map((row) => {
              const active =
                row.a === bits.a && row.b === bits.b && row.c === bits.c;
              return (
                <tr key={bitsLabel(row)} className={active ? 'active-row' : ''}>
                  <td>{row.a ? 1 : 0}</td>
                  <td>{row.b ? 1 : 0}</td>
                  <td>{row.c ? 1 : 0}</td>
                  <td>{row.out ? 1 : 0}</td>
                  <td>{active ? '← current' : row.out ? 'release' : 'revert'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>
    </div>
  );
}
