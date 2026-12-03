/**
 * TapeLock frontend config — everything chain/contract related comes
 * from env vars so M4 can point the SAME build at mainnet addresses
 * without touching frontend code.
 *
 *   VITE_RPC_URL             e.g. http://127.0.0.1:8545 (Anvil) or https://rpc.xlayer.tech
 *   VITE_CHAIN_ID            e.g. 31337 (Anvil) or 196 (X Layer mainnet)
 *   VITE_ESCROW_ADDRESS      TapeLockEscrow deployment (empty = not deployed yet)
 *   VITE_GUARDIAN_ADDRESS    TapeLockGuardian deployment
 *   VITE_PROCESSOR_ADDRESS   TapeOut processor (mock on Anvil, real on mainnet)
 *   VITE_CIRCUIT_ID          circuit id of the 2-of-3 majority circuit
 *
 * Env vars are baked in at BUILD time (Vite) — rebuild or redeploy
 * to change them; see README for the Vercel env-var flow.
 */

export const X_LAYER_CHAIN_ID = 196;
export const ANVIL_CHAIN_ID = 31337;

export const config = {
  rpcUrl: import.meta.env.VITE_RPC_URL || 'http://127.0.0.1:8545',
  chainId: Number(import.meta.env.VITE_CHAIN_ID || ANVIL_CHAIN_ID),
  escrowAddress: (import.meta.env.VITE_ESCROW_ADDRESS || '') as string,
  guardianAddress: (import.meta.env.VITE_GUARDIAN_ADDRESS || '') as string,
  processorAddress: (import.meta.env.VITE_PROCESSOR_ADDRESS || '') as string,
  circuitId: BigInt(import.meta.env.VITE_CIRCUIT_ID || '0'),
};

export const contractsConfigured = config.escrowAddress !== '' && config.guardianAddress !== '';

/** Human chain label for the header. */
export function chainLabel(): string {
  if (config.chainId === X_LAYER_CHAIN_ID) return 'X Layer mainnet (196)';
  if (config.chainId === ANVIL_CHAIN_ID) return 'Anvil local (31337)';
  return `Chain ${config.chainId}`;
}
