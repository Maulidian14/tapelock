import { useState } from 'react';
import type { Address } from 'viem';
import { connectWallet, walletName, shortAddress } from '../wallet';

export default function ConnectWallet({
  account,
  onAccount,
}: {
  account: Address | null;
  onAccount: (a: Address | null) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const a = await connectWallet();
      onAccount(a);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (account) {
    return (
      <div className="wallet connected">
        <span>
          {walletName()} · {shortAddress(account)}
        </span>
        <button className="ghost" onClick={() => onAccount(null)}>
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="wallet">
      <button className="primary" onClick={connect} disabled={busy}>
        {busy ? 'Connecting…' : `Connect ${walletName() === 'none' ? 'wallet' : walletName()}`}
      </button>
      {walletName() === 'none' && (
        <span className="warn">No injected wallet detected — install OKX Wallet or MetaMask.</span>
      )}
      {error && <span className="error">{error}</span>}
    </div>
  );
}
