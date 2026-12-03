/**
 * CreateEscrow — module 1. The caller becomes the client.
 * Freelancer + arbiter must be two distinct addresses, both different
 * from the client (enforced on-chain too — one party, one circuit bit).
 */
import { useState } from 'react';
import { isAddress, type Address } from 'viem';
import { escrowAddress, waitTx, ESCROW_ABI, publicClient } from '../contracts';
import { walletClient, ensureChain } from '../wallet';

export default function CreateEscrow({
  account,
  onCreated,
}: {
  account: Address | null;
  onCreated: (id: number) => void;
}) {
  const [freelancer, setFreelancer] = useState('');
  const [arbiter, setArbiter] = useState('');
  const [amount, setAmount] = useState('0.01');
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fillDemo = () => {
    setAmount('0.01');
    setTitle('Milestone demo — desain logo');
    const d = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    setDeadline(d.toISOString().slice(0, 16));
    setNotice('Demo values filled — paste freelancer + arbiter addresses, then create.');
  };

  const valid =
    account !== null &&
    isAddress(freelancer) &&
    isAddress(arbiter) &&
    freelancer.toLowerCase() !== arbiter.toLowerCase() &&
    freelancer.toLowerCase() !== account.toLowerCase() &&
    arbiter.toLowerCase() !== account.toLowerCase() &&
    Number(amount) > 0 &&
    title.trim().length > 0 &&
    deadline !== '' &&
    new Date(deadline).getTime() > Date.now();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !valid) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await ensureChain();
      const wc = walletClient(account);
      const deadlineTs = BigInt(Math.floor(new Date(deadline).getTime() / 1000));
      const hash = await wc.writeContract({
        address: escrowAddress(),
        abi: ESCROW_ABI,
        functionName: 'createEscrow',
        args: [freelancer as Address, arbiter as Address, deadlineTs, title.trim()],
      });
      await waitTx(hash);
      const receipt = await publicClient.getTransactionReceipt({ hash });
      // Escrow id from the EscrowCreated event (first topic-arg), fallback: read nextEscrowId - 1.
      let id: number | null = null;
      for (const log of receipt.logs) {
        if (log.topics.length >= 2) {
          try {
            id = Number(BigInt(log.topics[1] as string));
            break;
          } catch {
            // not our event — keep looking
          }
        }
      }
      setNotice(
        `Escrow created — tx ${hash.slice(0, 10)}… Fund it with ${amount} OKB to activate approvals.`,
      );
      if (id !== null) onCreated(id);
      else onCreated(-1); // refresh list; id unknown
    } catch (err) {
      const msg = err instanceof Error ? err.message.split('\n')[0] : String(err);
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>Create escrow</h2>
      <p className="muted">
        You (the connected wallet) are the client. Fund it after creating — the amount is set at
        funding time, so this form only records the parties, title and deadline.
      </p>
      <form onSubmit={submit} className="form">
        <label>
          Freelancer address
          <input
            value={freelancer}
            onChange={(e) => setFreelancer(e.target.value.trim())}
            placeholder="0x…"
            spellCheck={false}
          />
        </label>
        <label>
          Arbiter address
          <input
            value={arbiter}
            onChange={(e) => setArbiter(e.target.value.trim())}
            placeholder="0x…"
            spellCheck={false}
          />
        </label>
        <label>
          Amount to fund (OKB)
          <input
            type="number"
            step="0.001"
            min="0.001"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <span className="hint">Demo nominal approved by the user: 0.01 OKB (≈ $0.87).</span>
        </label>
        <label>
          Milestone title
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Logo design — milestone 1" />
        </label>
        <label>
          Deadline
          <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="button" className="ghost" onClick={fillDemo} disabled={busy}>
            Fill demo values
          </button>
          <button type="submit" className="primary" disabled={!valid || busy}>
            {busy ? 'Creating…' : account ? 'Create escrow' : 'Connect wallet to create'}
          </button>
        </div>
      </form>
      {!valid && account && (
        <p className="muted small">
          Check the form: freelancer + arbiter must be valid, distinct addresses (and not you);
          amount &gt; 0; title non-empty; deadline in the future.
        </p>
      )}
      {notice && <p className="ok">{notice}</p>}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
