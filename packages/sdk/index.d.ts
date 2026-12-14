export interface LockrConfig {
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

export interface LockrAccount {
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

export interface LockrStats {
  accounts: number;
  transactions: number;
  totalVolumeUgnot: number;
}

export const DEFAULT_CONFIG: Required<LockrConfig>;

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
  config?: LockrConfig;
}): string[];

export function formatShellCommand(bin: string, args: string[]): string;

export class LockrClient {
  config: Required<LockrConfig>;
  constructor(config?: LockrConfig);
  abciQuery(path: string, dataStr: string): Promise<string>;
  qeval(expr: string): Promise<string>;
  getDomainPrefix(): Promise<string>;
  getStats(): Promise<LockrStats>;
  listAccounts(): Promise<LockrAccount[]>;
  listAccountsPaginated(offset?: number, limit?: number): Promise<LockrAccount[]>;
  getAccount(accountId: string): Promise<LockrAccount | null>;
  computeTransferChallenge(accountId: string, toAddr: string, amountUgnot: number, memo?: string): Promise<string>;
  computeBatchTransferChallenge(accountId: string, recipientsCSV: string, amountsCSV: string, memo?: string): Promise<string>;
  computeSessionAddChallenge(accountId: string, keyId: string, edPubHex: string, maxPerTx: number, allowance: number, expiryHeight: number): Promise<string>;
  computeSessionRevokeChallenge(accountId: string, keyId: string): Promise<string>;
  computeGuardiansChallenge(accountId: string, guardiansCSV: string): Promise<string>;
  computeCancelRecoveryChallenge(accountId: string): Promise<string>;
  renderVault(path?: string): Promise<string>;
  exportWallet(accountId: string, opts?: { format?: "json" | "csv" }): Promise<Record<string, unknown> | string>;
  exportAppUsers(accountIds: string[], opts?: { format?: "json" | "csv" }): Promise<Record<string, unknown> | string>;
}

export interface LockrPolicy {
  id: string;
  name: string;
  maxPerTxUgnot: number;
  maxSessionAllowanceUgnot: number;
  allowedRecipients: string[];
  expiresAtHeight: number;
  requireBiometric: boolean;
}

export interface PolicyEvaluation {
  allowed: boolean;
  reason?: string;
}

export function createPolicy(policy?: Partial<LockrPolicy>): LockrPolicy;
export function evaluatePolicy(
  policy: LockrPolicy | undefined,
  action?: { to?: string; amountUgnot?: number; spentSoFarUgnot?: number; currentHeight?: number }
): PolicyEvaluation;

export class LockrApp {
  appId: string;
  client: LockrClient;
  constructor(options: {
    appId: string;
    loginMethods?: string[];
    embeddedWallets?: { createOnLogin?: "all-users" | "users-without-wallets" | "off" };
    policies?: Array<Partial<LockrPolicy>>;
    config?: LockrConfig;
  });
  getState(): {
    appId: string;
    ready: boolean;
    authenticated: boolean;
    user: { id: string; handle: string; linkedAccounts: string[] } | null;
    wallets: Array<{ walletClientType: "lockr"; handle: string; balanceUgnot: number; hasGuardians: boolean; sessionCount: number }>;
  };
  subscribe(listener: (state: ReturnType<LockrApp["getState"]>) => void): () => void;
  attachPolicy(policy: Partial<LockrPolicy>): LockrPolicy;
  checkPolicy(policyId: string, action: { to?: string; amountUgnot?: number; spentSoFarUgnot?: number; currentHeight?: number }): PolicyEvaluation;
  loginWithHandle(handle: string): Promise<ReturnType<LockrApp["getState"]>>;
  logout(): void;
  registerPasskey(params: { handle: string; rpName?: string; rpId?: string }): Promise<{ handle: string; credentialIdHex: string; pubKeyHex: string }>;
  prepareTransfer(params: { handle: string; to: string; amountUgnot: number; memo?: string; policyId?: string }): Promise<{ handle: string; to: string; amountUgnot: number; memo: string; challengeHex: string }>;
  prepareBatchTransfer(params: { handle: string; recipients: string[] | string; amountsUgnot: number[] | string; memo?: string }): Promise<{ handle: string; recipientsCSV: string; amountsCSV: string; memo: string; challengeHex: string }>;
  prepareGuardiansUpdate(params: { handle: string; guardians: string[] | string }): Promise<{ handle: string; guardiansCSV: string; challengeHex: string }>;
}

export function signWebhookPayload(payload: unknown, secret: string): Promise<string>;
export function verifyWebhookSignature(payload: unknown, signatureHex: string, secret: string): Promise<boolean>;

export class LockrServerClient {
  appId: string;
  client: LockrClient;
  constructor(options: { appId: string; appSecret: string; config?: LockrConfig });
  attachPolicy(policy: Partial<LockrPolicy>): LockrPolicy;
  getWallet(handle: string): Promise<LockrAccount | null>;
  listWallets(offset?: number, limit?: number): Promise<LockrAccount[]>;
  prepareAgentSession(params: {
    accountId: string;
    keyId: string;
    edPubHex: string;
    policyId?: string;
    expiryHeight: number;
  }): Promise<{ appId: string; accountId: string; keyId: string; policy: LockrPolicy; challengeHex: string }>;
  prepareRevokeSession(params: { accountId: string; keyId: string }): Promise<{ appId: string; accountId: string; keyId: string; challengeHex: string }>;
  verifyWebhook(payload: unknown, signatureHex: string): Promise<boolean>;
}
