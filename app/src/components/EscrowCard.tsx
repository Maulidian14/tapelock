/**
 * EscrowCard — one escrow: status + Fund / Approve / Release / Refund.
 * Release is callable by anyone once funded; the CIRCUIT decides —
 * 1-of-3 reverts with CircuitApprovalRejected and no funds move.
 * That revert is shown in full, not hidden: it is the demo's point.
 */
import { useState } from 'react';
import { formatEther, parseEther, type Address } from 'viem';
import {
  EscrowState,
  STATE_LABEL,
  evaluateOnChain,
  escrowAddress,
  waitTx,
  ESCROW_ABI,
  type EscrowData,
} from '../contracts';
import { walletClient, ensureChain, shortAddress } from '../wallet';
import CircuitPanel from './CircuitPanel';

function roleOf(e: EscrowData, account: Address | null): string | null {
  if (!account) return null;
  const a = account.toLowerCase();
  if (a === e.client.toLowerCase()) return 'client';
  if (a === e.freelancer.toLowerCase()) return 'freelancer';
  if (a === e.arbiter.toLowerCase()) return 'arbiter';
  return null;
}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('CircuitApprovalRejected')) {
    return (
      'CircuitApprovalRejected — fewer than 2 of 3 approved, so the circuit ' +
      'output 0 and the release reverted. No funds moved. (This is the ' +
      'expected 1-of-3 failure case.)'
    );
  }
  // viem wraps reverts; keep the first useful line plus the raw tail.
  const first = msg.split('\n')[0];
  return first.length > 300 ? first.slice(0, 300) + '…' : first;
}

export default function EscrowCard({
  escrow,
  account,
  feeBps,
  onRefresh,
}: {
  escrow: EscrowData;
  account: Address | null;
  feeBps: number;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fundAmount, setFundAmount] = useState('0.01');

  const role = roleOf(escrow, account);
  const isClient = role === 'client';
  const myBit =
    role === 'client' ? 0 : role === 'freelancer' ? 1 : role === 'arbiter' ? 2 : -1;
  const alreadyApproved = myBit >= 0 && ((escrow.approvals >> myBit) & 1) === 1;
  const deadlinePassed = Date.now() / 1000 > Number(escrow.deadline);
  const fee = (escrow.amount * BigInt(feeBps)) / 10000n;
  const net = escrow.amount - fee;

  async function send(
    label: string,
    fn: (wc: ReturnType<typeof walletClient>) => Promise<`0x${string}`>,
  ) {
    if (!account) {
      setError('Connect your wallet first.');
      return;
    }
    setBusy(label);
    setError(null);
    setNotice(null);
    setLastTx(null);
    try {
      await ensureChain();
      const wc = walletClient(account);
      const hash = await fn(wc);
      setLastTx(hash);
      await waitTx(hash);
      setNotice(`${label} confirmed — tx ${hash.slice(0, 10)}…`);
      onRefresh();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  const doFund = () =>
    send('Fund', async (wc) =>
      wc.writeContract({
        address: escrowAddress(),
        abi: ESCROW_ABI,
        functionName: 'fund',
        args: [BigInt(escrow.id)],
        value: parseEther(fundAmount),
      }),
    );

  const doApprove = () =>
    send('Approve', async (wc) =>
      wc.writeContract({
        address: escrowAddress(),
        abi: ESCROW_ABI,
        functionName: 'approve',
        args: [BigInt(escrow.id)],
      }),
    );

  const doRelease = () =>
    send('Release', async (wc) =>
      wc.writeContract({
        address: escrowAddress(),
        abi: ESCROW_ABI,
        functionName: 'release',
        args: [BigInt(escrow.id)],
      }),
    );

  const doRefund = () =>
    send('Refund', async (wc) =>
      wc.writeContract({
        address: escrowAddress(),
        abi: ESCROW_ABI,
        functionName: 'refund',
        args: [BigInt(escrow.id)],
      }),
    );

  const [preCheck, setPreCheck] = useState<boolean | null>(null);
  const checkCircuit = async () => {
    try {
      setPreCheck(await evaluateOnChain(escrow.approvals));
    } catch {
      setPreCheck(null);
    }
  };

  return (
    <article className="escrow-card">
      <header>
        <h3>
          #{escrow.id} — {escrow.title || '(no title)'}
        </h3>
        <span className={`state-badge s${escrow.state}`}>{STATE_LABEL[escrow.state]}</span>
      </header>

      <dl className="escrow-meta">
        <div>
          <dt>client</dt>
          <dd>
            {shortAddress(escrow.client)} {isClient && <em>(you)</em>}
          </dd>
        </div>
        <div>
          <dt>freelancer</dt>
          <dd>
            {shortAddress(escrow.freelancer)} {role === 'freelancer' && <em>(you)</em>}
          </dd>
        </div>
        <div>
          <dt>arbiter</dt>
          <dd>
            {shortAddress(escrow.arbiter)} {role === 'arbiter' && <em>(you)</em>}
          </dd>
        </div>
        <div>
          <dt>amount</dt>
          <dd>
            {formatEther(escrow.amount)} OKB
            {escrow.state === EscrowState.Funded &&
              `  (release pays ${formatEther(net)} to freelancer + ${formatEther(fee)} fee)`}
          </dd>
        </div>
        <div>
          <dt>deadline</dt>
          <dd>
            {new Date(Number(escrow.deadline) * 1000).toLocaleString()}
            {deadlinePassed && escrow.state === EscrowState.Funded && ' — passed, refund open'}
          </dd>
        </div>
        <div>
          <dt>approvals</dt>
          <dd>
            <span className="approval-bits">
              <span className={((escrow.approvals >> 0) & 1) === 1 ? 'bit on' : 'bit off'}>client</span>
              <span className={((escrow.approvals >> 1) & 1) === 1 ? 'bit on' : 'bit off'}>
                freelancer
              </span>
              <span className={((escrow.approvals >> 2) & 1) === 1 ? 'bit on' : 'bit off'}>arbiter</span>
            </span>
            <code> bits={escrow.approvals} ({escrow.approvals.toString(2).padStart(3, '0')})</code>
          </dd>
        </div>
      </dl>

      <CircuitPanel approvals={escrow.approvals} contractsLive={true} />

      <div className="actions">
        {escrow.state === EscrowState.Created && isClient && (
          <label className="fund-box">
            Fund amount (OKB)
            <input
              type="number"
              step="0.001"
              min="0.001"
              value={fundAmount}
              onChange={(e) => setFundAmount(e.target.value)}
            />
            <button disabled={busy !== null} onClick={doFund}>
              {busy === 'Fund' ? 'Funding…' : 'Fund escrow'}
            </button>
          </label>
        )}
        {escrow.state === EscrowState.Funded && role && !alreadyApproved && (
          <button disabled={busy !== null} onClick={doApprove}>
            {busy === 'Approve' ? 'Approving…' : `Approve as ${role}`}
          </button>
        )}
        {escrow.state === EscrowState.Funded && role && alreadyApproved && (
          <span className="muted">You already approved ✓</span>
        )}
        {escrow.state === EscrowState.Funded && (
          <>
            <button disabled={busy !== null} onClick={doRelease} className="primary">
              {busy === 'Release' ? 'Releasing…' : 'Release (circuit decides)'}
            </button>
            <button
              disabled={busy !== null}
              onClick={checkCircuit}
              className="ghost"
              title="Read guardian.evaluate() without sending a tx"
            >
              Pre-check circuit
            </button>
            {preCheck !== null && (
              <span className={preCheck ? 'ok' : 'warn'}>
                evaluate() = {preCheck ? '1 — would release' : '0 — would revert'}
              </span>
            )}
          </>
        )}
        {escrow.state === EscrowState.Funded && isClient && deadlinePassed && (
          <button disabled={busy !== null} onClick={doRefund} className="danger">
            {busy === 'Refund' ? 'Refunding…' : 'Refund (deadline passed)'}
          </button>
        )}
        {escrow.state === EscrowState.Created && !isClient && (
          <span className="muted">Waiting for the client to fund this escrow.</span>
        )}
        {escrow.state === EscrowState.Funded && !role && (
          <span className="muted">
            You are not a party to this escrow — you can still call Release (anyone can), the circuit
            decides.
          </span>
        )}
      </div>

      {notice && <p className="ok">{notice}</p>}
      {lastTx && <p className="muted small">tx: {lastTx}</p>}
      {error && <p className="error">{error}</p>}
    </article>
  );
}
