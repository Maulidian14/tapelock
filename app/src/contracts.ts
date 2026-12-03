/**
 * viem read/write helpers for TapeLockEscrow + TapeLockGuardian.
 * ABIs are copied from the compiled M2 contracts (contracts/out/…)
 * — never hand-written, so the frontend cannot drift from the chain.
 */
import {
  createPublicClient,
  http,
  parseEther,
  formatEther,
  type Address,
  type Hash,
} from 'viem';
import { config, X_LAYER_CHAIN_ID } from './config';
import escrowAbi from './abi/TapeLockEscrow.json';
import guardianAbi from './abi/TapeLockGuardian.json';

export const ESCROW_ABI = escrowAbi;
export const GUARDIAN_ABI = guardianAbi;

export const publicClient = createPublicClient({
  chain: {
    id: config.chainId,
    name: config.chainId === X_LAYER_CHAIN_ID ? 'X Layer' : 'Anvil',
    nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
    rpcUrls: { default: { http: [config.rpcUrl] } },
  },
  transport: http(config.rpcUrl),
});

export enum EscrowState {
  Created = 0,
  Funded = 1,
  Released = 2,
  Refunded = 3,
}

export const STATE_LABEL: Record<EscrowState, string> = {
  [EscrowState.Created]: 'Created — awaiting funding',
  [EscrowState.Funded]: 'Funded — awaiting approvals',
  [EscrowState.Released]: 'Released ✓',
  [EscrowState.Refunded]: 'Refunded',
};

export type EscrowData = {
  id: number;
  client: Address;
  freelancer: Address;
  arbiter: Address;
  amount: bigint;
  deadline: bigint;
  approvals: number;
  state: EscrowState;
  title: string;
};

export function escrowAddress(): Address {
  return config.escrowAddress as Address;
}

export function guardianAddress(): Address {
  return config.guardianAddress as Address;
}

export async function nextEscrowId(): Promise<number> {
  const n = await publicClient.readContract({
    address: escrowAddress(),
    abi: ESCROW_ABI,
    functionName: 'nextEscrowId',
  });
  return Number(n);
}

export async function readEscrow(id: number): Promise<EscrowData> {
  const r = (await publicClient.readContract({
    address: escrowAddress(),
    abi: ESCROW_ABI,
    functionName: 'escrows',
    args: [BigInt(id)],
  })) as [Address, Address, Address, bigint, bigint, number, number, string];
  return {
    id,
    client: r[0],
    freelancer: r[1],
    arbiter: r[2],
    amount: r[3],
    deadline: r[4],
    approvals: r[5],
    state: r[6] as EscrowState,
    title: r[7],
  };
}

export async function readAllEscrows(): Promise<EscrowData[]> {
  const n = await nextEscrowId();
  const out: EscrowData[] = [];
  for (let i = 0; i < n; i++) out.push(await readEscrow(i));
  return out;
}

/** On-chain circuit evaluation — the authority for the release decision. */
export async function evaluateOnChain(approvals: number): Promise<boolean> {
  return (await publicClient.readContract({
    address: guardianAddress(),
    abi: GUARDIAN_ABI,
    functionName: 'evaluate',
    args: [approvals],
  })) as boolean;
}

export async function readFeeBps(): Promise<number> {
  return Number(
    await publicClient.readContract({
      address: escrowAddress(),
      abi: ESCROW_ABI,
      functionName: 'FEE_BPS',
    }),
  );
}

export async function readCircuitId(): Promise<bigint> {
  return (await publicClient.readContract({
    address: guardianAddress(),
    abi: GUARDIAN_ABI,
    functionName: 'circuitId',
  })) as bigint;
}

/** Wait for a tx receipt; returns the receipt hash for display. */
export async function waitTx(hash: Hash): Promise<Hash> {
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export { parseEther, formatEther };
export type { Address, Hash };
