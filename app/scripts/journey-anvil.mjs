/**
 * TapeLock M3 — Anvil end-to-end journey test (NO mainnet, ever).
 *
 * Drives the SAME viem calls the frontend uses, against the M2 contracts
 * deployed to local Anvil (see contracts/script/Deploy.s.sol).
 *
 * Accounts are Anvil's well-known LOCAL-ONLY test keys (public, from the
 * Anvil log — worthless anywhere else; never use on a live chain):
 *   client (+fee recipient)  acct0 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
 *   freelancer               acct1 0x70997970C51812dc3A010C7d01b50e0d17dc79C8
 *   arbiter                  acct2 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
 *
 * Cases:
 *   A) success: create → fund 0.01 → approve client + freelancer →
 *      evaluate()=1 → release → freelancer +0.0099, fee +0.0001 exact.
 *   B) failure: create → fund 0.01 → approve client only →
 *      evaluate()=0 → release REVERTS CircuitApprovalRejected(1),
 *      funds unmoved, state stays Funded.
 *   C) refund: (same escrow as B) warp past deadline → refund →
 *      client gets 0.01 back, state Refunded.
 *   D) mirror check: guardian.evaluate() for all 8 bit patterns matches
 *      the JS 6-NAND netlist mirror (the frontend's CircuitPanel).
 *
 * Usage: node scripts/journey-anvil.mjs
 * Exit code 0 = all checks passed, 1 = any check failed.
 */
import { createPublicClient, createWalletClient, http, parseEther, formatEther, decodeErrorResult } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..', '..');

const deployments = JSON.parse(readFileSync(join(root, 'deployments', 'anvil.json'), 'utf8'));
const escrowAbi = JSON.parse(readFileSync(join(__dirname, '..', 'src', 'abi', 'TapeLockEscrow.json'), 'utf8'));
const guardianAbi = JSON.parse(readFileSync(join(__dirname, '..', 'src', 'abi', 'TapeLockGuardian.json'), 'utf8'));

const RPC = 'http://127.0.0.1:8545';
const ESCROW = deployments.TapeLockEscrow;
const GUARDIAN = deployments.TapeLockGuardian;

const client = privateKeyToAccount('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80');
const freelancer = privateKeyToAccount('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d');
const arbiter = privateKeyToAccount('0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a');

const publicClient = createPublicClient({ transport: http(RPC) });
const wallet = (account) => createWalletClient({ account, transport: http(RPC) });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

// JS mirror of the 6-NAND netlist (mirrors app/src/circuit.ts).
const nand = (x, y) => !(x && y);
function mirror(bits) {
  const a = !!(bits & 1), b = !!(bits & 2), c = !!(bits & 4);
  const n1 = nand(a, b), n2 = nand(b, c), n3 = nand(c, a);
  const q = nand(n1, n2), r = nand(q, q);
  return nand(r, n3);
}

async function gasCost(receipt) {
  return receipt.gasUsed * (receipt.effectiveGasPrice ?? 0n);
}

async function escrowState(id) {
  const r = await publicClient.readContract({ address: ESCROW, abi: escrowAbi, functionName: 'escrows', args: [BigInt(id)] });
  return { client: r[0], freelancer: r[1], arbiter: r[2], amount: r[3], deadline: r[4], approvals: r[5], state: r[6], title: r[7] };
}

async function main() {
  console.log('TapeLock M3 Anvil journey — escrow', ESCROW, 'guardian', GUARDIAN);
  console.log('client', client.address, '| freelancer', freelancer.address, '| arbiter', arbiter.address);

  // ---- D) mirror check: all 8 vectors --------------------------------
  for (let bits = 0; bits < 8; bits++) {
    const onChain = await publicClient.readContract({ address: GUARDIAN, abi: guardianAbi, functionName: 'evaluate', args: [bits] });
    check(`D  evaluate(${bits.toString(2).padStart(3, '0')}) on-chain=${onChain ? 1 : 0} mirror=${mirror(bits) ? 1 : 0}`, onChain === mirror(bits));
  }

  // Chain time, NOT the wall clock: case C warps Anvil's clock forward,
  // so a later run would compute a deadline already in the past.
  const chainNow = async () => (await publicClient.getBlock()).timestamp;
  const now = await chainNow();

  // ---- A) success path -------------------------------------------------
  const nextId = Number(await publicClient.readContract({ address: ESCROW, abi: escrowAbi, functionName: 'nextEscrowId' }));
  const idA = nextId;
  const deadlineA = now + 7n * 24n * 3600n;
  const fBalBefore = await publicClient.getBalance({ address: freelancer.address });
  const cBalBefore = await publicClient.getBalance({ address: client.address });

  let hash = await wallet(client).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'createEscrow', args: [freelancer.address, arbiter.address, deadlineA, 'Milestone demo — desain logo'] });
  let rc = await publicClient.waitForTransactionReceipt({ hash });
  const gasCreate = await gasCost(rc);
  check('A  createEscrow mined', rc.status === 'success', `tx ${hash.slice(0, 12)}…`);

  hash = await wallet(client).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'fund', args: [BigInt(idA)], value: parseEther('0.01') });
  rc = await publicClient.waitForTransactionReceipt({ hash });
  const gasFund = await gasCost(rc);
  let e = await escrowState(idA);
  check('A  funded 0.01, state=Funded', e.state === 1 && e.amount === parseEther('0.01'), `state=${e.state} amount=${formatEther(e.amount)}`);

  hash = await wallet(client).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'approve', args: [BigInt(idA)] });
  rc = await publicClient.waitForTransactionReceipt({ hash });
  const gasApproveClient = await gasCost(rc);
  hash = await wallet(freelancer).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'approve', args: [BigInt(idA)] });
  rc = await publicClient.waitForTransactionReceipt({ hash });
  const gasApproveFreelancer = await gasCost(rc);
  e = await escrowState(idA);
  check('A  approvals=0b011 (client+freelancer)', e.approvals === 0b011, `approvals=${e.approvals}`);

  const ev = await publicClient.readContract({ address: GUARDIAN, abi: guardianAbi, functionName: 'evaluate', args: [0b011] });
  check('A  evaluate(011)=1 before release', ev === true);

  hash = await wallet(arbiter).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'release', args: [BigInt(idA)] });
  rc = await publicClient.waitForTransactionReceipt({ hash });
  const gasRelease = await gasCost(rc);
  check('A  release tx mined', rc.status === 'success');
  e = await escrowState(idA);
  check('A  state=Released after release', e.state === 2, `state=${e.state}`);
  // Exact balance accounting (payout = balance delta + gas paid on own txs).
  const fBalAfter = await publicClient.getBalance({ address: freelancer.address });
  const payout = (fBalAfter - fBalBefore) + gasApproveFreelancer;
  check('A  freelancer received exactly 0.0099 (net of 1% fee)', payout === parseEther('0.0099'), `payout=${formatEther(payout)}`);
  const cBalAfter = await publicClient.getBalance({ address: client.address });
  const feeBack = (cBalAfter - cBalBefore) + gasCreate + gasFund + gasApproveClient + parseEther('0.01');
  check('A  fee recipient (client) got exactly 0.0001 fee', feeBack === parseEther('0.0001'), `fee=${formatEther(feeBack)}`);
  const escrowBalAfterA = await publicClient.getBalance({ address: ESCROW });
  check('A  escrow contract holds 0 after release', escrowBalAfterA === 0n, `balance=${formatEther(escrowBalAfterA)}`);

  // ---- B) failure path: 1-of-3 -----------------------------------------
  const idB = idA + 1;
  const deadlineB = now + 3600n;
  hash = await wallet(client).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'createEscrow', args: [freelancer.address, arbiter.address, deadlineB, 'Milestone demo — gagal 1-of-3'] });
  await publicClient.waitForTransactionReceipt({ hash });
  hash = await wallet(client).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'fund', args: [BigInt(idB)], value: parseEther('0.01') });
  await publicClient.waitForTransactionReceipt({ hash });
  hash = await wallet(client).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'approve', args: [BigInt(idB)] });
  await publicClient.waitForTransactionReceipt({ hash });
  e = await escrowState(idB);
  check('B  approvals=0b001 (client only)', e.approvals === 0b001, `approvals=${e.approvals}`);
  const evB = await publicClient.readContract({ address: GUARDIAN, abi: guardianAbi, functionName: 'evaluate', args: [0b001] });
  check('B  evaluate(001)=0 before release', evB === false);

  // Simulate first to capture the revert reason cleanly. NOTE: the
  // CircuitApprovalRejected error is defined in the GUARDIAN, not the
  // escrow ABI — viem cannot decode the name from the escrow ABI
  // alone, so decode the raw revert data with the guardian ABI.
  function findDataHex(err) {
    const seen = new Set();
    let cur = err;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (typeof cur.data === 'string' && cur.data.startsWith('0x')) return cur.data;
      cur = cur.cause;
    }
    return null;
  }
  let simDecoded = null;
  let simError = '';
  try {
    await publicClient.simulateContract({ address: ESCROW, abi: escrowAbi, functionName: 'release', args: [BigInt(idB)], account: arbiter.address });
  } catch (err) {
    simError = String(err?.message ?? err);
    const hex = findDataHex(err);
    if (hex) {
      try {
        simDecoded = decodeErrorResult({ abi: guardianAbi, data: hex });
      } catch {
        simDecoded = null;
      }
    }
  }
  check(
    'B  release simulation reverts CircuitApprovalRejected(1)',
    simDecoded?.errorName === 'CircuitApprovalRejected' && Number(simDecoded.args?.[0]) === 1,
    simDecoded ? `decoded: ${simDecoded.errorName}(${simDecoded.args})` : `raw: ${simError.split('\n')[0].slice(0, 120)}`,
  );

  let realReverted = false;
  let realError = '';
  try {
    hash = await wallet(arbiter).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'release', args: [BigInt(idB)] });
    rc = await publicClient.waitForTransactionReceipt({ hash });
    realReverted = rc.status === 'reverted';
  } catch (err) {
    realReverted = true;
    realError = String(err?.message ?? err);
  }
  check('B  real release tx reverts (no funds move)', realReverted, realError.split('\n')[0].slice(0, 100));
  e = await escrowState(idB);
  check('B  state stays Funded after failed release', e.state === 1, `state=${e.state}`);
  const escrowBalAfterB = await publicClient.getBalance({ address: ESCROW });
  check('B  escrow still holds 0.01 after failed release', escrowBalAfterB === parseEther('0.01'), `balance=${formatEther(escrowBalAfterB)}`);

  // ---- C) refund after deadline ----------------------------------------
  await publicClient.request({ method: 'anvil_setNextBlockTimestamp', params: [Number(deadlineB) + 1] });
  await publicClient.request({ method: 'evm_mine', params: [] });
  const cBalBeforeRefund = await publicClient.getBalance({ address: client.address });
  hash = await wallet(client).writeContract({ address: ESCROW, abi: escrowAbi, functionName: 'refund', args: [BigInt(idB)] });
  rc = await publicClient.waitForTransactionReceipt({ hash });
  const gasRefund = await gasCost(rc);
  check('C  refund tx mined', rc.status === 'success');
  e = await escrowState(idB);
  check('C  state=Refunded after refund', e.state === 3, `state=${e.state}`);
  const cBalAfterRefund = await publicClient.getBalance({ address: client.address });
  const refunded = (cBalAfterRefund - cBalBeforeRefund) + gasRefund;
  check('C  client got exactly 0.01 back', refunded === parseEther('0.01'), `refunded=${formatEther(refunded)}`);
  const escrowBalFinal = await publicClient.getBalance({ address: ESCROW });
  check('C  escrow contract holds 0 at the end', escrowBalFinal === 0n, `balance=${formatEther(escrowBalFinal)}`);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) {
    console.log('FAILED:', failed.map((f) => f.name).join(' | '));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('JOURNEY CRASHED:', err);
  process.exit(1);
});
