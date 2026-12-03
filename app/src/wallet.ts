/**
 * Wallet connect via the injected provider — OKX Wallet first,
 * MetaMask (or any EIP-1193 wallet) as fallback.
 *
 * OKX Wallet injects BOTH `window.okxwallet` and `window.ethereum`;
 * preferring `window.okxwallet` keeps the user on the ecosystem
 * wallet. No WalletConnect / no extra deps (viem only).
 */

import { createWalletClient, custom, type Address } from 'viem';
import { config, X_LAYER_CHAIN_ID, ANVIL_CHAIN_ID } from './config';

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
    okxwallet?: EIP1193Provider;
  }
}

export type EIP1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
  isMetaMask?: boolean;
  isOkxWallet?: boolean;
};

/** The injected provider to use: OKX Wallet first, else window.ethereum. */
export function injectedProvider(): EIP1193Provider | null {
  if (typeof window === 'undefined') return null;
  if (window.okxwallet) return window.okxwallet;
  if (window.ethereum) return window.ethereum;
  return null;
}

export function walletName(): 'OKX Wallet' | 'MetaMask / injected' | 'none' {
  if (typeof window === 'undefined') return 'none';
  if (window.okxwallet) return 'OKX Wallet';
  if (window.ethereum) return 'MetaMask / injected';
  return 'none';
}

/** Connect: request accounts, return the first account. */
export async function connectWallet(): Promise<Address> {
  const provider = injectedProvider();
  if (!provider) {
    throw new Error(
      'No injected wallet found. Install OKX Wallet or MetaMask, then refresh.',
    );
  }
  const accounts = (await provider.request({
    method: 'eth_requestAccounts',
  })) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error('Wallet returned no accounts.');
  }
  return accounts[0] as Address;
}

/** viem wallet client bound to the injected provider + configured chain. */
export function walletClient(account: Address) {
  const provider = injectedProvider();
  if (!provider) throw new Error('No injected wallet found.');
  return createWalletClient({
    account,
    chain: {
      id: config.chainId,
      name: config.chainId === X_LAYER_CHAIN_ID ? 'X Layer' : 'Anvil',
      nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
      rpcUrls: { default: { http: [config.rpcUrl] } },
    },
    transport: custom(provider),
  });
}

/**
 * Ask the wallet to switch to the configured chain. For Anvil (31337)
 * the chain is usually not in the wallet — add it first. For X Layer
 * mainnet (196) OKX Wallet ships it natively; MetaMask may need the add.
 */
export async function ensureChain(): Promise<void> {
  const provider = injectedProvider();
  if (!provider) throw new Error('No injected wallet found.');
  const chainIdHex = `0x${config.chainId.toString(16)}`;
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainIdHex }],
    });
  } catch (err) {
    const e = err as { code?: number };
    if (e?.code !== 4902) throw err; // 4902 = chain not added yet
    const params =
      config.chainId === X_LAYER_CHAIN_ID
        ? {
            chainId: chainIdHex,
            chainName: 'X Layer',
            nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
            rpcUrls: ['https://rpc.xlayer.tech'],
            blockExplorerUrls: ['https://www.okx.com/explorer/xlayer'],
          }
        : {
            chainId: chainIdHex,
            chainName: 'Anvil Local',
            nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
            rpcUrls: [config.rpcUrl],
            blockExplorerUrls: [],
          };
    await provider.request({ method: 'wallet_addEthereumChain', params: [params] });
  }
}

export function shortAddress(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export { ANVIL_CHAIN_ID };
