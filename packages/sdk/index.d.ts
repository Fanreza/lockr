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

export interface SignetPolicy {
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

export function createPolicy(policy?: Partial<SignetPolicy>): SignetPolicy;
export function evaluatePolicy(
  policy: SignetPolicy | undefined,
  action?: { to?: string; amountUgnot?: number; spentSoFarUgnot?: number; currentHeight?: number }
): PolicyEvaluation;

export class SignetApp {
  appId: string;
  client: SignetClient;
  constructor(options: {
    appId: string;
    loginMethods?: string[];
    embeddedWallets?: { createOnLogin?: "all-users" | "users-without-wallets" | "off" };
    policies?: Array<Partial<SignetPolicy>>;
    config?: SignetConfig;
  });
  getState(): {
    appId: string;
    ready: boolean;
    authenticated: boolean;
    user: { id: string; handle: string; linkedAccounts: string[] } | null;
    wallets: Array<{ walletClientType: "signet"; handle: string; balanceUgnot: number; hasGuardians: boolean; sessionCount: number }>;
  };
  subscribe(listener: (state: ReturnType<SignetApp["getState"]>) => void): () => void;
  attachPolicy(policy: Partial<SignetPolicy>): SignetPolicy;
  checkPolicy(policyId: string, action: { to?: string; amountUgnot?: number; spentSoFarUgnot?: number; currentHeight?: number }): PolicyEvaluation;
  loginWithHandle(handle: string): Promise<ReturnType<SignetApp["getState"]>>;
  logout(): void;
  registerPasskey(params: { handle: string; rpName?: string; rpId?: string }): Promise<{ handle: string; credentialIdHex: string; pubKeyHex: string }>;
  prepareTransfer(params: { handle: string; to: string; amountUgnot: number; memo?: string; policyId?: string }): Promise<{ handle: string; to: string; amountUgnot: number; memo: string; challengeHex: string }>;
  prepareBatchTransfer(params: { handle: string; recipients: string[] | string; amountsUgnot: number[] | string; memo?: string }): Promise<{ handle: string; recipientsCSV: string; amountsCSV: string; memo: string; challengeHex: string }>;
  prepareGuardiansUpdate(params: { handle: string; guardians: string[] | string }): Promise<{ handle: string; guardiansCSV: string; challengeHex: string }>;
}

export function signWebhookPayload(payload: unknown, secret: string): Promise<string>;
export function verifyWebhookSignature(payload: unknown, signatureHex: string, secret: string): Promise<boolean>;

export class SignetServerClient {
  appId: string;
  client: SignetClient;
  constructor(options: { appId: string; appSecret: string; config?: SignetConfig });
  attachPolicy(policy: Partial<SignetPolicy>): SignetPolicy;
  getWallet(handle: string): Promise<SignetAccount | null>;
  listWallets(offset?: number, limit?: number): Promise<SignetAccount[]>;
  prepareAgentSession(params: {
    accountId: string;
    keyId: string;
    edPubHex: string;
    policyId?: string;
    expiryHeight: number;
  }): Promise<{ appId: string; accountId: string; keyId: string; policy: SignetPolicy; challengeHex: string }>;
  prepareRevokeSession(params: { accountId: string; keyId: string }): Promise<{ appId: string; accountId: string; keyId: string; challengeHex: string }>;
  verifyWebhook(payload: unknown, signatureHex: string): Promise<boolean>;
}
