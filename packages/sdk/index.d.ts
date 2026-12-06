export interface SignetConfig {
  rpcUrl?: string;
  chainId?: string;
  vaultPath?: string;
  gnowebUrl?: string;
}

export interface AuditEntry {
  action: string;
  detail: string;
  height: number;
  signer: string;
}

export interface SignetAccount {
  id: string;
  rpId: string;
  origin: string;
  alg: number;
  algName: string;
  pubKeyHex: string;
  requireUV: boolean;
  nonce: number;
  lastSignCount: number;
  balanceUgnot: number;
  txCount: number;
  guardianCount: number;
  sessionCount: number;
  hasPendingRecovery: boolean;
  recoveryExecutableHeight?: number;
  domainPrefix: string;
  audit: AuditEntry[];
}

export interface SignetStats {
  accounts: number;
  transactions: number;
  totalVolumeUgnot: number;
}

export const DEFAULT_CONFIG: Required<SignetConfig>;

export function extractP256PublicKeyFromSPKI(spkiInput: ArrayBuffer | Uint8Array): string;

export function buildAdenaContractMessage(params: {
  caller: string;
  func: string;
  args?: Array<string | number | boolean>;
  send?: string;
  vaultPath?: string;
}): {
  type: "/vm.m_call";
  value: {
    caller: string;
    send: string;
    pkg_path: string;
    func: string;
    args: string[];
  };
};

export function buildGnokeyCallArgs(params: {
  func: string;
  args?: Array<string | number | boolean>;
  send?: string;
  gasWanted?: string | number;
  gasFee?: string;
  keyName?: string;
  config?: SignetConfig;
}): string[];

export function formatShellCommand(bin: string, args: string[]): string;

export class SignetClient {
  config: Required<SignetConfig>;
  constructor(config?: SignetConfig);
  abciQuery(path: string, dataStr: string): Promise<string>;
  qeval(expr: string): Promise<string>;
  getDomainPrefix(): Promise<string>;
  getStats(): Promise<SignetStats>;
  listAccounts(): Promise<SignetAccount[]>;
  listAccountsPaginated(offset?: number, limit?: number): Promise<SignetAccount[]>;
  getAccount(accountId: string): Promise<SignetAccount | null>;
  computeTransferChallenge(accountId: string, toAddr: string, amountUgnot: number, memo?: string): Promise<string>;
  computeBatchTransferChallenge(accountId: string, recipientsCSV: string, amountsCSV: string, memo?: string): Promise<string>;
  computeSessionAddChallenge(accountId: string, keyId: string, edPubHex: string, maxPerTx: number, allowance: number, expiryHeight: number): Promise<string>;
  computeSessionRevokeChallenge(accountId: string, keyId: string): Promise<string>;
  computeGuardiansChallenge(accountId: string, guardiansCSV: string): Promise<string>;
  computeCancelRecoveryChallenge(accountId: string): Promise<string>;
  renderVault(path?: string): Promise<string>;
}
