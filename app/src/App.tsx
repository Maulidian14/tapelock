import { useCallback, useEffect, useState } from 'react';
import type { Address } from 'viem';
import { config, contractsConfigured, chainLabel } from './config';
import { readAllEscrows, readFeeBps, type EscrowData } from './contracts';
import ConnectWallet from './components/ConnectWallet';
import CreateEscrow from './components/CreateEscrow';
import EscrowCard from './components/EscrowCard';
import CircuitPanel from './components/CircuitPanel';

export default function App() {
  const [account, setAccount] = useState<Address | null>(null);
  const [escrows, setEscrows] = useState<EscrowData[]>([]);
  const [feeBps, setFeeBps] = useState(100);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!contractsConfigured) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [list, fee] = await Promise.all([readAllEscrows(), readFeeBps()]);
      setEscrows(list);
      setFeeBps(fee);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message.split('\n')[0] : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>TapeLock</h1>
          <p className="tagline">
            Milestone escrow where the release decision is a taped-out 2-of-3 circuit — not an
            if-statement.
          </p>
        </div>
        <ConnectWallet account={account} onAccount={setAccount} />
      </header>

      <div className="chain-bar">
        <span>
          Chain: <b>{chainLabel()}</b> · RPC <code>{config.rpcUrl}</code>
        </span>
        <span>
          Fee: <b>{feeBps / 100}%</b> on release · Escrow:{' '}
          <code>{config.escrowAddress || 'not configured'}</code>
        </span>
      </div>

      {!contractsConfigured && (
        <div className="notice-box">
          <strong>Contracts not configured yet.</strong> This build is pointed at{' '}
          <code>{config.rpcUrl}</code> but no escrow/guardian addresses are set
          (M4 deploys them to X Layer mainnet). Set <code>VITE_ESCROW_ADDRESS</code> and{' '}
          <code>VITE_GUARDIAN_ADDRESS</code> and rebuild — no code changes needed. The circuit
          explorer below works without a chain connection.
          <CircuitPanel approvals={0b011} contractsLive={false} />
        </div>
      )}

      {contractsConfigured && (
        <>
          <CreateEscrow account={account} onCreated={() => refresh()} />

          <section className="panel">
            <div className="section-head">
              <h2>Escrows ({escrows.length})</h2>
              <button className="ghost" onClick={refresh} disabled={loading}>
                {loading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
            {loadError && <p className="error">Failed to read escrows: {loadError}</p>}
            {escrows.length === 0 && !loading && !loadError && (
              <p className="muted">
                No escrows yet. Create the first one above — the demo nominal is 0.01 OKB.
              </p>
            )}
            {escrows.map((e) => (
              <EscrowCard
                key={e.id}
                escrow={e}
                account={account}
                feeBps={feeBps}
                onRefresh={refresh}
              />
            ))}
          </section>
        </>
      )}

      <footer className="footer">
        <p>
          TapeLock — OKX X Layer TapeOut Accelerate hackathon. Release rule: MAJ(a,b,c) = ab + bc
          + ca, 6 NAND gates.{' '}
          <a href="https://github.com/Maulidian14/tapelock" target="_blank" rel="noreferrer">
            github.com/Maulidian14/tapelock
          </a>
        </p>
        <p className="muted small">
          Agent never transacts on mainnet. Deploy + tape-out are user self-sign steps (M4).
        </p>
      </footer>
    </div>
  );
}
