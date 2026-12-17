import BigNumber from "bignumber.js";
import { AssetId, ByteUtil, Hashing, Pubkey, Pubkeyhash, Seckey, Hashsig, Signing, Uint256 } from "./algorithm";
import { Ledger } from "./schema";
import { Types } from "./types";

BigNumber.config({ DECIMAL_PLACES: 18, ROUNDING_MODE: 1 });

const WEBSOCKET_TIMEOUT = 24000;

export type FetchAllCallback<T> = (offset: number, count: number) => Promise<T[] | null>;
export type NodeMessage = (method: string, message: { args: any, error: unknown } | { args: any, result: any }, size: number) => void;
export type NodeEvent = (event: { type: string, result: any }) => void;
export type ValidatorStore = (value: string | null) => void;
export type ValidatorLoad = () => string | null;
export type CacheStore = (path: string, value?: any) => boolean | Promise<boolean>;
export type CacheLoad = (path: string) => any | null | Promise<any | null>;
export type CacheKeys = () => string[] | Promise<string[]>;
export type PromiseCallback = (data: any) => void;
export type ClearCallback = () => any;
export type PreflightCallback = (cache: any) => any;

export enum EventType {
  Error,
  Transfer,
  TransferIsolated,
  TransferFee,
  BridgePolicy,
  BridgeTransaction,
  BridgeAccount,
  BridgeQueue,
  BridgeTransfer,
  BridgeAttester,
  BridgeParticipant,
  WitnessAccount,
  WitnessTransaction,
  WitnessAsset,
  CallLink,
  CallSend,
  RollupReceipt,
  Unknown
}

export type EventData = {
  type: EventType.Error,
  message: string
} | {
  type: EventType.Transfer,
  asset: AssetId,
  from: string,
  to: string,
  value: BigNumber
} | {
  type: EventType.TransferIsolated,
  asset: AssetId,
  owner: string,
  supply: BigNumber,
  reserve: BigNumber
} | {
  type: EventType.TransferFee,
  asset: AssetId,
  owner: string,
  fee: BigNumber
} | {
  type: EventType.BridgePolicy,
  asset: AssetId,
  bridgeHash: string
} | {
  type: EventType.BridgeTransaction,
  asset: AssetId,
  bridgeHash: string,
  nonce: BigNumber
} | {
  type: EventType.BridgeAccount,
  asset: AssetId,
  bridgeHash: string,
  nonce: BigNumber
} | {
  type: EventType.BridgeQueue,
  asset: AssetId,
  bridgeHash: string,
  size: BigNumber
} | {
  type: EventType.BridgeTransfer,
  asset: AssetId,
  bridgeHash: string,
  value: BigNumber
} | {
  type: EventType.BridgeAttester,
  owner: string
} | {
  type: EventType.BridgeParticipant,
  owner: string
} | {
  type: EventType.WitnessAccount,
  asset: AssetId,
  purpose: 'routing' | 'bridge' | 'witness',
  addresses: string[]
} | {
  type: EventType.WitnessTransaction,
  asset: AssetId,
  stateHash: string
} | {
  type: EventType.WitnessAsset,
  asset: AssetId,
  stateHash: string
} | {
  type: EventType.CallLink,
  bridgeHash: string,
  asset: AssetId,
  routingAddress: string
} | {
  type: EventType.CallSend,
  bridgeHash: string,
  asset: AssetId,
  routingAddress: string
  value: BigNumber
} | {
  type: EventType.RollupReceipt,
  transactionHash: string,
  executionIndex: BigNumber,
  relativeGasUse: BigNumber
} | {
  type: EventType.Unknown,
  event: BigNumber,
  args: any[]
}

export type SummaryState = {
  account: {
    balances: Record<string, Record<string, { asset: AssetId, supply: BigNumber, reserve: BigNumber }>>,
    fees: Record<string, Record<string, { asset: AssetId, fee: BigNumber }>>
  },
  bridge: {
    policies: Record<string, Record<string, { asset: AssetId }>>,
    transactions: Record<string, Record<string, { asset: AssetId, nonce: BigNumber }>>,
    accounts: Record<string, Record<string, { asset: AssetId, nonce: BigNumber }>>,
    queues: Record<string, Record<string, { asset: AssetId, size: BigNumber }>>,
    balances: Record<string, Record<string, { asset: AssetId, supply: BigNumber }>>,
    attesters: Set<string>,
    participants: Set<string>,
    migrations: Record<string, boolean>
  },
  witness: {
    accounts: Record<string, { asset: AssetId, purpose: 'routing' | 'bridge' | 'witness', aliases: string[] }>,
    transactions: Record<string, { asset: AssetId, stateHashes: string[] }>,
    assets: Record<string, { asset: AssetId, stateHashes: string[] }>
  },
  receipts: Record<string, { executionIndex: number, relativeGasUse: BigNumber }>,
  errors: string[],
  events: EventData[]
};

export type TransactionInput = {
  asset: AssetId;
  nonce?: string | number | BigNumber;
  gasPrice?: string | number | BigNumber;
  gasLimit?: string | number | BigNumber;
  method: {
    type: Ledger.Transaction | Ledger.Commitment | Ledger.Unknown,
    args: { [key: string]: any }
  }
}

export type TransactionOutput = {
  hash: string,
  data: string,
  receipt: any;
  body: {
    signature: Hashsig,
    asset: AssetId,
    nonce: Uint256,
    gasPrice: BigNumber,
    gasLimit: Uint256
  } & { [key: string]: any }
}

export enum WalletType {
  Mnemonic = 'mnemonic',
  SecretKey = 'secretkey',
  PublicKey = 'publickey',
  Address = 'address'
}

export enum NetworkType {
  Mainnet = 'mainnet',
  Testnet = 'testnet',
  Regtest = 'regtest'
}

export enum ValidatorStatus {
  Unknown = 0,
  Offline = 1,
  Online = 2
}

export class WalletKeychain {
  type: WalletType | null = null;
  mnemonic: string[] | null = null;
  secretKey: Seckey | null = null;
  publicKey: Pubkey | null = null;
  publicKeyHash: Pubkeyhash | null = null;
  address: string | null = null;

  isValid(): boolean {
    switch (this.type) {
      case WalletType.Mnemonic:
        return this.mnemonic != null && this.secretKey != null && this.publicKey != null && this.publicKeyHash != null && this.address != null;
      case WalletType.SecretKey:
        return this.secretKey != null && this.publicKey != null && this.publicKeyHash != null && this.address != null;
      case WalletType.PublicKey:
        return this.publicKey != null && this.publicKeyHash != null && this.address != null;
      case WalletType.Address:
        return this.publicKeyHash != null && this.address != null;
      default:
        return false;
    }
  }
  static fromMnemonic(mnemonic: string[]): WalletKeychain | null {
    if (mnemonic.length != 24)
      return null;

    const secretKey = Signing.deriveSecretKeyFromMnemonic(mnemonic.join(' '));
    if (!secretKey)
      return null;

    const serialized = Signing.encodeSecretKey(secretKey);
    if (!serialized)
      return null;

    const result = this.fromSecretKey(serialized);
    if (!result)
      return null;

    result.mnemonic = mnemonic;
    result.type = WalletType.Mnemonic;
    return result;
  }
  static fromSecretKey(secretKey: string): WalletKeychain | null {
    const result = new WalletKeychain();
    result.type = WalletType.SecretKey;
    result.secretKey = Signing.decodeSecretKey(secretKey);
    if (!result.secretKey)
        return null;

    result.publicKey = Signing.derivePublicKey(result.secretKey);
    if (!result.publicKey)
      return null;

    result.publicKeyHash = Signing.derivePublicKeyHash(result.publicKey);
    if (!result.publicKeyHash)
      return null;

    result.address = Signing.encodeAddress(result.publicKeyHash);
    return result;
  }
  static fromPublicKey(publicKey: string): WalletKeychain | null {
    const result = new WalletKeychain();
    result.type = WalletType.PublicKey;
    result.publicKey = Signing.decodePublicKey(publicKey);
    if (!result.publicKey)
      return null;

    result.publicKeyHash = Signing.derivePublicKeyHash(result.publicKey);
    if (!result.publicKeyHash)
      return null;

    result.address = Signing.encodeAddress(result.publicKeyHash);
    return result;
  }
  static fromAddress(address: string): WalletKeychain | null {
    const result = new WalletKeychain();
    result.type = WalletType.Address;
    result.address = address;
    result.publicKeyHash = Signing.decodeAddress(result.address);
    if (!result.publicKeyHash)
      return null;

    return result;
  }
}

export class EventResolver {
  static calculateSummaryState(events?: { event: BigNumber, args: any[] }[]): SummaryState {
    const result: SummaryState = {
      account: {
        balances: { },
        fees: { }
      },
      bridge: {
        policies: { },
        transactions: { },
        accounts: { },
        queues: { },
        balances: { },
        attesters: new Set<string>(),
        participants: new Set<string>(),
        migrations: { }
      },
      witness: {
        accounts: { },
        transactions: { },
        assets: { }
      },
      receipts: { },
      errors: [],
      events: []
    };
    if (!events || !Array.isArray(events))
      return result;

    const isNumber = (v: any) => typeof v == 'string' && v.startsWith('0x') ? false : BigNumber.isBigNumber(v) || new BigNumber(v, 10).isFinite();
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      const size = result.events.length;
      switch (event.event.toNumber()) {
        case 0: {
          if (event.args.length >= 1 && typeof event.args[0] == 'string') {
            result.errors.push(event.args[0]);
            result.events.push({ type: EventType.Error, message: event.args[0] });
          }
          break;
        }
        case Types.AccountBalance: {
          if (event.args.length >= 4 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && typeof event.args[1] == 'string' && typeof event.args[2] == 'string' && isNumber(event.args[3])) {
            const [assetId, from, to, value] = event.args;
            const fromAddress = Signing.encodeAddress(new Pubkeyhash(from)) || from;
            const toAddress = Signing.encodeAddress(new Pubkeyhash(to)) || to;
            const asset = new AssetId(assetId);
            if (!result.account.balances[fromAddress])
              result.account.balances[fromAddress] = { };
            if (!result.account.balances[fromAddress][asset.handle])
              result.account.balances[fromAddress][asset.handle] = { asset: asset, supply: new BigNumber(0), reserve: new BigNumber(0) };
            if (!result.account.balances[toAddress])
              result.account.balances[toAddress] = { };
            if (!result.account.balances[toAddress][asset.handle])
              result.account.balances[toAddress][asset.handle] = { asset: asset, supply: new BigNumber(0), reserve: new BigNumber(0) };

            const fromState = result.account.balances[fromAddress][asset.handle];
            fromState.supply = fromState.supply.minus(value);
            
            const toState = result.account.balances[toAddress][asset.handle];
            toState.supply = toState.supply.plus(value);
            result.events.push({ type: EventType.Transfer, asset: asset, from: fromAddress, to: toAddress, value: new BigNumber(value) });
          } else if (event.args.length >= 4 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && typeof event.args[1] == 'string' && isNumber(event.args[2]) && isNumber(event.args[3])) {
            const [assetId, owner, supply, reserve] = event.args;
            const ownerAddress = Signing.encodeAddress(new Pubkeyhash(owner)) || owner;
            const asset = new AssetId(assetId);
            if (!result.account.balances[ownerAddress])
              result.account.balances[ownerAddress] = { };
            if (!result.account.balances[ownerAddress][asset.handle])
              result.account.balances[ownerAddress][asset.handle] = { asset: asset, supply: new BigNumber(0), reserve: new BigNumber(0) };

            const ownerState = result.account.balances[ownerAddress][asset.handle];
            ownerState.supply = ownerState.supply.plus(supply);
            ownerState.reserve = ownerState.reserve.plus(reserve);
            result.events.push({ type: EventType.TransferIsolated, asset: asset, owner: ownerAddress, supply: new BigNumber(supply), reserve: new BigNumber(reserve) });
          } else if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && typeof event.args[1] == 'string' && isNumber(event.args[2])) {
            const [assetId, owner, fee] = event.args;
            const ownerAddress = Signing.encodeAddress(new Pubkeyhash(owner)) || owner;
            const asset = new AssetId(assetId);
            if (!result.account.balances[ownerAddress])
              result.account.balances[ownerAddress] = { };
            if (!result.account.balances[ownerAddress][asset.handle])
              result.account.balances[ownerAddress][asset.handle] = { asset: asset, supply: new BigNumber(0), reserve: new BigNumber(0) };

            if (!result.account.fees[ownerAddress])
              result.account.fees[ownerAddress] = { };
            if (!result.account.fees[ownerAddress][asset.handle])
              result.account.fees[ownerAddress][asset.handle] = { asset: asset, fee: new BigNumber(0) };

            const balanceState = result.account.balances[ownerAddress][asset.handle];
            const feeState = result.account.fees[ownerAddress][asset.handle];
            balanceState.supply = balanceState.supply.plus(fee);
            feeState.fee = feeState.fee.plus(fee);
            result.events.push({ type: EventType.TransferFee, asset: asset, owner: ownerAddress, fee: new BigNumber(fee) });
          }
          break;
        }
        case Types.BridgeInstance: {
          if (event.args.length < 2 || !(isNumber(event.args[0]) || typeof event.args[0] == 'string') || !(typeof event.args[1] == 'string' || isNumber(event.args[1])))
            break;

          const [assetId, bridgeHash] = event.args;
          const asset = new AssetId(assetId);
          const hash = new Uint256(bridgeHash.toString()).toHex();
          if (event.args.length == 2) {
            if (!result.bridge.policies[hash])
              result.bridge.policies[hash] = { };
            result.bridge.policies[hash][asset.handle] = { asset: asset };
            result.events.push({ type: EventType.BridgePolicy, asset: asset, bridgeHash: hash });
          } else if (event.args.length == 4 && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && event.args[3]) {
            const nonce = new BigNumber(event.args[2].toString());
            if (!result.bridge.transactions[hash])
              result.bridge.transactions[hash] = { };
            result.bridge.transactions[hash][asset.handle] = { asset: asset, nonce: nonce };
            result.events.push({ type: EventType.BridgeTransaction, asset: asset, bridgeHash: hash, nonce: nonce });
          } else if (event.args.length == 4 && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && !event.args[3]) {
            const nonce = new BigNumber(event.args[2].toString());
            if (!result.bridge.accounts[hash])
              result.bridge.accounts[hash] = { };
            result.bridge.accounts[hash][asset.handle] = { asset: asset, nonce: nonce };
            result.events.push({ type: EventType.BridgeAccount, asset: asset, bridgeHash: hash, nonce: nonce });
          }
          break;
        }
        case Types.BridgeQueue: {
          if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && isNumber(event.args[2])) {
            const [assetId, bridgeHash, size] = event.args;
            const asset = new AssetId(assetId);
            const hash = new Uint256(bridgeHash.toString()).toHex();
            if (!result.bridge.queues[hash])
              result.bridge.queues[hash] = { };
            if (!result.bridge.queues[hash][asset.handle])
              result.bridge.queues[hash][asset.handle] = { asset: asset, size: new BigNumber(size) };
            else
              result.bridge.queues[hash][asset.handle].size = new BigNumber(size);
            result.events.push({ type: EventType.BridgeQueue, asset: asset, bridgeHash: hash, size: new BigNumber(size) });
          }
          break;
        }
        case Types.BridgeBalance: {
          if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && isNumber(event.args[2])) {
            const [assetId, bridgeHash, value] = event.args;
            const asset = new AssetId(assetId);
            const hash = new Uint256(bridgeHash.toString()).toHex();
            if (!result.bridge.balances[hash])
              result.bridge.balances[hash] = { };
            if (!result.bridge.balances[hash][asset.handle])
              result.bridge.balances[hash][asset.handle] = { asset: asset, supply: new BigNumber(0) };
            
            const state = result.bridge.balances[hash][asset.handle];
            state.supply = state.supply.plus(value);
            result.events.push({ type: EventType.BridgeTransfer, asset: asset, bridgeHash: hash, value: new BigNumber(value) });
          }
          break;
        }
        case Types.WitnessAccount: {
          if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && isNumber(event.args[1])) {
            const [assetId, addressPurpose, addressAliases] = [event.args[0], event.args[1], event.args.slice(2)];
            const asset = new AssetId(assetId);
            let purpose: any;
            switch (addressPurpose.toNumber()) {
              case 1:
                purpose = 'routing';
                break;
              case 2:
                purpose = 'bridge';
                break;
              case 0:
              default:
                purpose = 'witness';
                break;
            }
            
            if (!result.witness.accounts[asset.handle])
              result.witness.accounts[asset.handle] = { asset: asset, purpose: purpose, aliases: [] };

            const addressState = result.witness.accounts[asset.handle];
            addressState.purpose = purpose;
            for (let i = 0; i < addressAliases.length; i++) {
              if (typeof addressAliases[i] == 'string')
                addressState.aliases.push(addressAliases[i]);
            }
            result.events.push({ type: EventType.WitnessAccount, asset: asset, purpose: purpose, addresses: addressAliases });
          }
          break;
        }
        case Types.WitnessTransaction: {
          if (event.args.length == 2 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string')) {
            const [assetId, stateHash] = event.args;
            const asset = new AssetId(assetId);
            const hash = new Uint256(stateHash.toString()).toHex();
            if (result.witness.transactions[asset.handle] != null)
              result.witness.transactions[asset.handle].stateHashes.push(hash);
            else
              result.witness.transactions[asset.handle] = { asset: asset, stateHashes: [hash] };
            result.events.push({ type: EventType.WitnessTransaction, asset: asset, stateHash: hash });
          }
          break;
        }
        case Types.WitnessAsset: {
          if (event.args.length == 2 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string')) {
            const [assetId, stateHash] = event.args;
            const asset = new AssetId(assetId);
            const hash = new Uint256(stateHash.toString()).toHex();
            if (result.witness.assets[asset.handle] != null)
              result.witness.assets[asset.handle].stateHashes.push(hash);
            else
              result.witness.assets[asset.handle] = { asset: asset, stateHashes: [hash] };
            result.events.push({ type: EventType.WitnessAsset, asset: asset, stateHash: hash });
          }
          break;
        }
        case Types.Call: {
          if (event.args.length == 4 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && new Uint256(event.args[0]).toInteger() == Types.Route && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && typeof event.args[3] == 'string') {
            const [_, bridgeHash, assetId, routingAddress] = event.args;
            result.events.push({ type: EventType.CallLink, bridgeHash: bridgeHash.toString(), asset: new AssetId(assetId), routingAddress: routingAddress.toString() });
          } else if (event.args.length == 5 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && new Uint256(event.args[0]).toInteger() == Types.Withdraw && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && typeof event.args[3] == 'string' && (isNumber(event.args[4]) || typeof event.args[4] == 'string')) {
            const [_, bridgeHash, assetId, routingAddress, value] = event.args;
            result.events.push({ type: EventType.CallSend, bridgeHash: bridgeHash.toString(), asset: new AssetId(assetId), routingAddress: routingAddress.toString(), value: new BigNumber(value.toString()) });
          }
          break;
        }
        case Types.Rollup: {
          if (event.args.length == 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && (isNumber(event.args[2]) || typeof event.args[2] == 'string')) {
            const [transactionHash, index, relativeGasUse] = event.args;
            result.receipts[new Uint256(transactionHash.toString()).toHex()] = {
              executionIndex: new BigNumber(index).toNumber(),
              relativeGasUse: new BigNumber(relativeGasUse.toString()),
            };
            result.events.push({ type: EventType.RollupReceipt, transactionHash: transactionHash, executionIndex: new BigNumber(index), relativeGasUse: new BigNumber(relativeGasUse.toString()) });
          }
          break;
        }
        case Types.Route: 
        case Types.Withdraw: {
          if (event.args.length == 1 && typeof event.args[0] == 'string') {
            const [owner] = event.args;
            const ownerAddress = Signing.encodeAddress(new Pubkeyhash(owner)) || owner;
            if (!result.bridge.attesters.size && !result.bridge.participants.size) {
              result.bridge.attesters.add(ownerAddress);
              result.events.push({ type: EventType.BridgeAttester, owner: ownerAddress });
            } else {
              result.bridge.participants.add(ownerAddress);
              result.events.push({ type: EventType.BridgeParticipant, owner: ownerAddress });
            }
          }
          break;
        }
        case Types.Setup: {
          if (event.args.length == 2 && typeof event.args[0] == 'boolean' && typeof event.args[1] == 'string') {
            const [selfMigration, owner] = event.args;
            const ownerAddress = Signing.encodeAddress(new Pubkeyhash(owner)) || owner;
            result.bridge.participants.add(ownerAddress);
            result.bridge.migrations[ownerAddress] = selfMigration;
            result.events.push({ type: EventType.BridgeParticipant, owner: ownerAddress });
          }
          break;
        }
        default:
          break;
      }
      if (size == result.events.length)
        result.events.push({ type: EventType.Unknown, event: event.event, args: event.args });
    }

    return result;
  }
  static calculateAssetRecords(data: any[]): Record<string, any[]> {
    const result: Record<string, any[]> = { };
    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      const assetId = item.asset != null && (BigNumber.isBigNumber(item.asset.id) || typeof item.asset.id == 'string') ? item.asset.id : null;
      const assetHandle = assetId != null ? new AssetId(assetId).handle || '' : '';
      if (!result[assetHandle])
        result[assetHandle] = [item];
      else
        result[assetHandle].push(item);
    }
    return result;
  }
  static isSummaryStateEmpty(state: SummaryState, address?: string): boolean {
    if (address != null) {
      return !state.errors.length &&
        !state.account.balances[address] &&
        !state.bridge.balances[address] &&
        !state.bridge.attesters.size &&
        !state.bridge.participants.size &&
        !Object.keys(state.bridge.transactions).length &&
        !Object.keys(state.bridge.accounts).length &&
        !Object.keys(state.bridge.policies).length &&
        !Object.keys(state.witness.accounts).length &&
        !Object.keys(state.witness.transactions).length &&
        !Object.keys(state.receipts).length;
    } else {
      return !state.errors.length &&
        !state.bridge.attesters.size &&
        !state.bridge.participants.size &&
        !Object.keys(state.bridge.balances).length &&
        !Object.keys(state.bridge.transactions).length &&
        !Object.keys(state.bridge.accounts).length &&
        !Object.keys(state.bridge.policies).length &&
        !Object.keys(state.account.balances).length &&
        !Object.keys(state.witness.accounts).length &&
        !Object.keys(state.witness.transactions).length &&
        !Object.keys(state.receipts).length;
    }
  }
}

export class RPC {
  static validator: string | null = 'p2p.tangent.cash';
  static status: ValidatorStatus = ValidatorStatus.Unknown;
  static requests = {
    pending: new Map<string, { method: string, resolve: PromiseCallback } >(),
    count: 0
  };
  static topics: {
    id: string,
    blocks?: boolean,
    transactions?: boolean,
    addresses: string[],
  } = {
    id: '',
    blocks: undefined,
    transactions: undefined,
    addresses: []
  };
  static awaitables: ((active: boolean) => void)[] = [];
  static socket: WebSocket | null = null;
  static forcePolicy: null | 'cache' | 'no-cache' = null;
  static onNodeEvent: NodeEvent | null = null;
  static onNodeMessage: NodeMessage | null = null;
  static onValidatorStore: ValidatorStore | null = null;
  static onValidatorLoad: ValidatorLoad | null = null;
  static onCacheStore: CacheStore | null = null;
  static onCacheLoad: CacheLoad | null = null;
  static onCacheKeys: CacheKeys | null = null;

  private static resetTopics() {
    this.topics.id = '';
    this.topics.blocks = undefined;
    this.topics.transactions = undefined;
    this.topics.addresses = [];
  }
  private static fetchData(data: any): any {
    if (!data.error)
      return this.fetchObject(data.result)

    const message = data.error.message ? data.error.message : '';
    const code = data.error.code ? data.error.code.toString() : '0';
    const hash = ByteUtil.uint8ArrayToHexString(Hashing.hash160(ByteUtil.byteStringToUint8Array(message + ' / ' + code)));
    return new Error(`${message} — E${hash.substring(0, 8).toUpperCase()}`);
  }
  private static fetchResult(hash: string, data: any): any[] | undefined {    
    if (!data || Array.isArray(data) || data.result === undefined) {
      return undefined;
    } else if (this.onCacheStore != null && hash != null && data.error == null)
      this.onCacheStore(hash, data.result);
    return this.fetchData(data);   
  }
  static fetchObject(data: any): any {
    if (typeof data == 'string') {
      try {
        if (!data.startsWith('0x')) {
          const numeric = new BigNumber(data, 10).dp(18);
          if (data.startsWith(ByteUtil.bigNumberToString(numeric)) || data.startsWith(numeric.toExponential()))
            return numeric;
        }
      } catch { }
    }
    else if (typeof data == 'number') {
      return new BigNumber(data);
    }
    else if (typeof data == 'object') {
      for (let key in data) {
        data[key] = this.fetchObject(data[key]);
      }
    } else if (Array.isArray(data)) {
      for (let i = 0; i < data.length; i++) {
        data[i] = this.fetchObject(data[i]);
      }
    }
    return data;
  }
  static async fetch<T>(policy: 'cache' | 'no-cache', method: string, args?: any[], preflightCache?: PreflightCallback): Promise<T | null> {
    if (this.forcePolicy != null) {
      policy = this.forcePolicy;
      this.forcePolicy = null;
    }

    const hash = ByteUtil.uint8ArrayToHexString(Hashing.hash512(ByteUtil.utf8StringToUint8Array(JSON.stringify([method, args || []]))));
    if (this.onCacheLoad != null && (policy == 'cache' || preflightCache)) {
      let cache = this.onCacheLoad(hash);
      cache = (cache instanceof Promise ? await cache : cache);
      if (cache != null) {
        const cachedValue = this.fetchObject(cache);
        if (preflightCache)
          preflightCache(cachedValue);
        if (policy == 'cache')
          return cachedValue;
      }
    }

    const id = (++this.requests.count).toString();
    const body = {
      jsonrpc: '2.0',
      id: id,
      method: method,
      params: Array.isArray(args) ? args : []
    };
    const content = JSON.stringify(body);
    let result = undefined;
    try {
      await this.connectSocket();
      if (!this.socket)
        throw new Error('connection not acquired');

      const data: [any, number] = await new Promise((resolve, reject) => {
        const context = { method: method, resolve: (_: any) => { } };
        const timeout = setTimeout(() => context.resolve(new Error('connection timed out')), WEBSOCKET_TIMEOUT);
        context.resolve = (data: [any, number] | Error) => {
          this.requests.pending.delete(id);
          clearTimeout(timeout);
          if (data instanceof Error)
            reject(data);
          else
            resolve(data);
        };
        this.requests.pending.set(id, context);
        if (this.socket != null)
          this.socket.send(content);
        else
          context.resolve(new Error('connection reset'));
      });
      result = this.fetchResult(hash, data[0]);
      if (this.onNodeMessage)
        this.onNodeMessage(method, { args: body, result: data[0] }, content.length + data[1]);
    } catch (exception) {
      if (this.onNodeMessage)
        this.onNodeMessage(method, { args: body, error: exception }, content.length);
    }
  
    if (result !== undefined) {
      if (result instanceof Error)
        throw result;

      return result as T;
    } else if (this.onCacheLoad != null) {
      let cache = this.onCacheLoad(hash);
      cache = (cache instanceof Promise ? await cache : cache);
      if (cache != null)
        return this.fetchObject(cache);
    }

    return null;
  }
  static async fetchAll<T>(callback: FetchAllCallback<T>): Promise<T[] | null> {
    const count = 48;
    let result: T[] = [];
    let offset = 0;
    while (true) {
      try {
        const data = await callback(offset, count);
        if (data == null)
          return null;
        else if (!Array.isArray(data) || !data.length)
          break;
  
        offset += data.length;
        result = result.concat(data);
        if (data.length < count)
          break;
      } catch (exception) {
        if (result.length > 0)
          break;
        
        throw exception;
      }
    }
    return result;
  }
  static connectSocket(): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (!this.socket) {
        this.awaitables.push(resolve);
        if (this.awaitables.length == 1)
          this.connectSocketInternal();
      } else {
        resolve(true);
      }
    });
  }
  private static async connectSocketInternal(): Promise<boolean> {
    try {
      if (!this.validator) {
        if (!this.onValidatorLoad)
          throw false;

        this.validator = this.onValidatorLoad();
        if (!this.validator)
          throw false;
      }

      const target = new URL('tcp://' + this.validator);
      const secure = (target.port == '443' || this.requiresSecureTransport(target.hostname));
      const location = [`ws${secure ? 's' : ''}://${this.validator}/`, this.validator];
      const connection = await new Promise<WebSocket>((resolve, reject) => {
        const socket = new WebSocket(location[0]);
        socket.onopen = () => resolve(socket);
        socket.onerror = (error) => reject(new Error('websocket connection error - ' + error.type));
      });
      if (this.onNodeMessage)
        this.onNodeMessage('relay', { args: null, result: null }, 0);
      this.socket = connection;
      this.socket.onopen = null;
      this.socket.onerror = null;
      this.socket.onmessage = (event) => {
        const message = event.data;
        if (!this.socket || typeof message != 'string')
          return;

        try {
          const data: any = JSON.parse(message);
          if (data != null && typeof data.id != 'undefined') {
            if (typeof data.notification == 'object') {
              const notification = data.notification;
              if (notification != null && typeof notification.type == 'string' && typeof notification.result != 'undefined') {
                if (this.onNodeEvent)
                  this.onNodeEvent(notification);
              }
            } else if (typeof data.result != 'undefined' && data.id != null) {
              const response = this.requests.pending.get(data.id.toString());
              if (response != null)
                response.resolve([data, message.length]);
            }
          }
        } catch { }
      };
      this.socket.onclose = () => {
        this.disconnectSocket();
        this.connectSocket();
      };
      this.status = ValidatorStatus.Online;
    } catch (exception) {
      this.status = ValidatorStatus.Offline;
      if (this.onNodeMessage)
        this.onNodeMessage('relay', { args: null, error: exception }, 0);
    }
  
    const success = this.status == ValidatorStatus.Online;
    if (this.awaitables.length > 0) {
      [...this.awaitables].forEach((callback) => callback(success));
      this.awaitables = [];
    }
    return success;
  }
  static async disconnectSocket(): Promise<boolean> {
    this.status = ValidatorStatus.Offline;
    if (this.awaitables.length > 0) {
      [...this.awaitables].forEach((callback) => callback(false));
      this.awaitables = [];
    }
    for (let id in this.requests.pending) {
      const response = this.requests.pending.get(id);
      if (response != null)
        response.resolve(new Error('connection reset'));
    }

    this.requests.pending.clear();
    if (!this.socket)
      return true;
    
    this.socket.onopen = null;
    this.socket.onerror = null;
    this.socket.onmessage = null;
    this.socket.onclose = null;
    this.socket.close();
    this.socket = null;
    this.resetTopics();
    return true;
  }
  static applyValidator(validator: string | null): void {
    this.validator = validator;
    this.status = ValidatorStatus.Unknown;
    if (this.onValidatorStore)
      this.onValidatorStore(validator);
  }
  static applyImplementation(implementation: {
    onNodeEvent?: NodeEvent,
    onNodeMessage?: NodeMessage,
    onValidatorStore?: ValidatorStore,
    onValidatorLoad?: ValidatorLoad,
    onCacheStore?: CacheStore,
    onCacheLoad?: CacheLoad,
    onCacheKeys?: CacheKeys,
  }): void {
    this.onNodeEvent = implementation.onNodeEvent || null;
    this.onNodeMessage = implementation.onNodeMessage || null;
    this.onValidatorStore = implementation.onValidatorStore || null;
    this.onValidatorLoad = implementation.onValidatorLoad || null;
    this.onCacheStore = implementation.onCacheStore || null;
    this.onCacheLoad = implementation.onCacheLoad || null;
    this.onCacheKeys = implementation.onCacheKeys || null;
  }
  static requiresSecureTransport(address: string): boolean {
    if (address == 'localhost')
      return false;
    else if (typeof window != 'undefined' && window?.location?.protocol == 'https:')
      return true;

    const ipv4Pattern = /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    const ipv6Pattern = /^(?:[A-Fa-f0-9]{1,4}:){7}[A-Fa-f0-9]{1,4}$/;
    return !ipv4Pattern.test(address) && !ipv6Pattern.test(address);
  }
  static async clearCache(): Promise<void> {
    if (this.onCacheKeys != null && this.onCacheStore != null) {
      let keys = this.onCacheKeys();
      keys = (keys instanceof Promise ? await keys : keys);
      for (let key in keys) {
        this.onCacheStore(keys[key]);
      }
    }
  }
  static forcedPolicy<T>(policy: 'cache' | 'no-cache', callback: () => Promise<T>): Promise<T> {
    this.forcePolicy = policy;
    return callback();
  }
  static decodeTransaction(hexMessage: string): Promise<any> {
    return this.fetch('cache', 'decodetransaction', [hexMessage]);
  }
  static simulateTransaction(hexMessage: string): Promise<any | null> {
    return this.fetch('no-cache', 'simulatetransaction', [hexMessage]);
  }
  static submitTransaction(hexMessage: string): Promise<string | null> {
    return this.fetch('no-cache', 'submittransaction', [hexMessage]);
  }
  static callTransaction(asset: AssetId, fromAddress: string, toAddress: string, method: string, args: any[]): Promise<any | null> {
    return this.fetch('no-cache', 'calltransaction', [asset.handle, fromAddress, toAddress, method, ...args]);
  }
  static estimateBridgeFee(asset: AssetId, amount?: string | null): Promise<{ tip: BigNumber, index: BigNumber, quotes: { signature: string, asset: AssetId, expiry_block_number: BigNumber, fee: BigNumber }[] } | null> {
    return this.fetch('no-cache', 'estimatebridgefee', amount != null && amount.length > 0 ? [asset.handle, amount] : [asset.handle]).then((result: any) => {
      if (Array.isArray(result?.quotes)) {
        for (let i = 0; i < result.quotes.length; i++) {
          result.quotes[i].asset = new AssetId(result.quotes[i].asset?.id);
        }
      }
      return result;
    }) as any;
  }
  static async subscribeTopics(addresses: string[], blocks?: boolean, transactions?: boolean): Promise<number | null> {
    const topics: any[] = [addresses.join(','), blocks, transactions].filter((v) => v !== undefined);
    const id = topics.join(',');
    if (id == this.topics.id)
      return 0;
    
    const result = await this.fetch<number>('no-cache', 'subscribe', topics);
    this.topics.id = id;
    this.topics.blocks = blocks;
    this.topics.transactions = transactions;
    this.topics.addresses = addresses;
    return result;
  }
  static async unsubscribeTopics(): Promise<void> {
    if (this.topics.id.length > 0) {
      await this.fetch('no-cache', 'unsubscribe');
      this.resetTopics();
    }
  }
  static getWallet(): Promise<{ secretKey: string, publicKey: string, publicKeyHash: string, address: string } | null> {
    return this.fetch('no-cache', 'getwallet');
  }
  static getBlockchains(): Promise<any[] | null> {
    return this.fetch('cache', 'getblockchains', []);
  }
  static getBestBridgeInstancesBySecurity(asset: AssetId, offset: number, count: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getbestbridgeinstancesbysecurity', [asset.handle, offset, count]);
  }
  static getBestBridgeInstancesByBalance(asset: AssetId, offset: number, count: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getbestbridgeinstancesbybalance', [asset.handle, offset, count]);
  }
  static getNextAccountNonce(address: string): Promise<BigNumber | string | null> {
    return this.fetch('no-cache', 'getnextaccountnonce', [address]);
  }
  static getWitnessProgram(hashcode: string): Promise<{ hashcode: string, storage: string } | null> {
    return this.fetch('cache', 'getwitnessprogram', [hashcode]);
  }
  static getAccountProgram(address: string): Promise<{ hashcode: string } | null> {
    return this.fetch('cache', 'getaccountprogram', [address]);
  }
  static getAccountBalance(address: string, asset: AssetId): Promise<{ supply: BigNumber, reserve: BigNumber, balance: BigNumber } | null> {
    return this.fetch('no-cache', 'getaccountbalance', [address, asset.handle]);
  }
  static getAccountBalances(address: string, offset: number, count: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getaccountbalances', [address, offset, count]);
  }
  static getValidatorProduction(address: string): Promise<any | null> {
    return this.fetch('no-cache', 'getvalidatorproduction', [address]);
  }
  static getValidatorProductionWithRewards(address: string): Promise<any | null> {
    return this.fetch('no-cache', 'getvalidatorproductionwithrewards', [address]);
  }
  static getValidatorParticipation(address: string): Promise<any | null> {
    return this.fetch('no-cache', 'getvalidatorparticipation', [address]);
  }
  static getValidatorParticipationWithRewards(address: string): Promise<any | null> {
    return this.fetch('no-cache', 'getvalidatorparticipationwithrewards', [address]);
  }
  static getValidatorAttestations(address: string, offset: number, count: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getvalidatorattestations', [address, offset, count]);
  }
  static getValidatorAttestationsWithRewards(address: string): Promise<any[] | null> {
    return this.fetch('no-cache', 'getvalidatorattestationswithrewards', [address]);
  }
  static getBridgeBalances(address: string, offset: number, count: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getbridgebalances', [address, offset, count]);
  }
  static getWitnessAccount(address: string, asset: AssetId, walletAddress: string): Promise<any | null> {
    return this.fetch('no-cache', 'getwitnessaccount', [address, asset.handle, walletAddress]);
  }
  static getWitnessAccounts(address: string, offset: number, count: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getwitnessaccounts', [address, offset, count]);
  }
  static getWitnessAccountsByPurpose(address: string, purpose: 'witness' | 'routing' | 'bridge', offset: number, count: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getwitnessaccountsbypurpose', [address, purpose, offset, count]);
  }
  static getMempoolTransactionsByOwner(address: string, offset: number, count: number, direction?: number, unrolling?: number): Promise<any[] | null> {
    const args = [address, offset, count];
    if (direction != null)
      args.push(direction);
    if (unrolling != null)
      args.push(unrolling);
    return this.fetch('no-cache', 'getmempooltransactionsbyowner', args);
  }
  static getBlockTransactionsByHash(hash: string, unrolling?: number): Promise<any[] | null> {
    return this.fetch('cache', 'getblocktransactionsbyhash', unrolling != null ? [hash, unrolling] : [hash]);
  }
  static getBlockTransactionsByNumber(number: number, unrolling?: number): Promise<any[] | null> {
    return this.fetch('cache', 'getblocktransactionsbynumber', unrolling != null ? [number, unrolling] : [number]);
  }
  static getFinalizedTransactions(offset: number, count: number, unrolling?: number): Promise<any[] | null> {
    return this.fetch('no-cache', 'getfinalizedtransactions', unrolling ? [offset, count, unrolling] : [offset, count]);
  }
  static getTransactionsByOwner(address: string | string[], offset: number, count: number, direction?: number, unrolling?: number): Promise<any[] | null> {
    const args = [Array.isArray(address) ? address.join(',') : address, offset, count];
    if (direction != null)
      args.push(direction);
    if (unrolling != null)
      args.push(unrolling);
    return this.fetch('no-cache', 'gettransactionsbyowner', args);
  }
  static getTransactionsByHash(hash: string, unrolling?: number): Promise<any[] | null> {
    return this.fetch('cache', 'gettransactionsbyhash', unrolling != null ? [hash, unrolling] : [hash]);
  }
  static getTransactionByHash(hash: string, unrolling?: number): Promise<any | null> {
    return this.fetch('cache', 'gettransactionbyhash', unrolling != null ? [hash, unrolling] : [hash]);
  }
  static getMempoolPreattestations(offset: number, count: number, filters?: { addresses: string[], transactionId?: string, memoAccount?: string }): Promise<any | null> {
    return this.fetch('no-cache', 'getmempoolpreattestations', filters ? [offset, count, filters.transactionId || '', filters.addresses.join(','), filters.memoAccount || ''] : [offset, count]);
  }
  static getMempoolTransactionByHash(hash: string): Promise<any | null> {
    return this.fetch('cache', 'getmempooltransactionbyhash', [hash]);
  }
  static getWitnessAsset(asset: AssetId): Promise<any> {
    return this.fetch('cache', 'getwitnessasset', [asset.handle]);
  }
  static getAssetHolders(asset: AssetId, filter: BigNumber | string | number): Promise<number | null> {
    return this.fetch('no-cache', 'getassetholders', [asset.handle, filter]);
  }
  static getBlocks(number: number, count: number): Promise<string[] | null> {
    return this.fetch('cache', 'getblocks', [number, count]);
  }
  static getBlockByNumber(number: number, unrolling?: number): Promise<any | null> {
    return this.fetch('cache', 'getblockbynumber', unrolling != null ? [number, unrolling] : [number]);
  }
  static getBlockByHash(hash: string, unrolling?: number): Promise<any | null> {
    return this.fetch('cache', 'getblockbyhash', unrolling != null ? [hash, unrolling] : [hash]);
  }
  static getBlockTipNumber(): Promise<BigNumber | string | null> {
    return this.fetch('no-cache', 'getblocktipnumber', []);
  }
  static getBlockTipHash(): Promise<string | null> {
    return this.fetch('no-cache', 'getblocktiphash', []);
  }
  static getGasPrice(asset: AssetId, percentile?: number): Promise<{ price: BigNumber, paid: boolean } | null> {
    return this.fetch('no-cache', 'getgasprice', percentile != null ? [asset.handle, percentile] : [asset.handle]);
  }
}
