"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RPC = exports.EventResolver = exports.WalletKeychain = exports.ValidatorStatus = exports.NetworkType = exports.WalletType = exports.EventType = void 0;
const bignumber_js_1 = __importDefault(require("bignumber.js"));
const algorithm_1 = require("./algorithm");
const types_1 = require("./types");
bignumber_js_1.default.config({ DECIMAL_PLACES: 18, ROUNDING_MODE: 1 });
const WEBSOCKET_TIMEOUT = 24000;
var EventType;
(function (EventType) {
    EventType[EventType["Error"] = 0] = "Error";
    EventType[EventType["Transfer"] = 1] = "Transfer";
    EventType[EventType["TransferIsolated"] = 2] = "TransferIsolated";
    EventType[EventType["TransferFee"] = 3] = "TransferFee";
    EventType[EventType["BridgePolicy"] = 4] = "BridgePolicy";
    EventType[EventType["BridgeTransaction"] = 5] = "BridgeTransaction";
    EventType[EventType["BridgeAccount"] = 6] = "BridgeAccount";
    EventType[EventType["BridgeQueue"] = 7] = "BridgeQueue";
    EventType[EventType["BridgeTransfer"] = 8] = "BridgeTransfer";
    EventType[EventType["BridgeAttester"] = 9] = "BridgeAttester";
    EventType[EventType["BridgeParticipant"] = 10] = "BridgeParticipant";
    EventType[EventType["WitnessAccount"] = 11] = "WitnessAccount";
    EventType[EventType["WitnessTransaction"] = 12] = "WitnessTransaction";
    EventType[EventType["WitnessAsset"] = 13] = "WitnessAsset";
    EventType[EventType["CallLink"] = 14] = "CallLink";
    EventType[EventType["CallSend"] = 15] = "CallSend";
    EventType[EventType["RollupReceipt"] = 16] = "RollupReceipt";
    EventType[EventType["Unknown"] = 17] = "Unknown";
})(EventType || (exports.EventType = EventType = {}));
var WalletType;
(function (WalletType) {
    WalletType["Mnemonic"] = "mnemonic";
    WalletType["SecretKey"] = "secretkey";
    WalletType["PublicKey"] = "publickey";
    WalletType["Address"] = "address";
})(WalletType || (exports.WalletType = WalletType = {}));
var NetworkType;
(function (NetworkType) {
    NetworkType["Mainnet"] = "mainnet";
    NetworkType["Testnet"] = "testnet";
    NetworkType["Regtest"] = "regtest";
})(NetworkType || (exports.NetworkType = NetworkType = {}));
var ValidatorStatus;
(function (ValidatorStatus) {
    ValidatorStatus[ValidatorStatus["Unknown"] = 0] = "Unknown";
    ValidatorStatus[ValidatorStatus["Offline"] = 1] = "Offline";
    ValidatorStatus[ValidatorStatus["Online"] = 2] = "Online";
})(ValidatorStatus || (exports.ValidatorStatus = ValidatorStatus = {}));
class WalletKeychain {
    constructor() {
        this.type = null;
        this.mnemonic = null;
        this.secretKey = null;
        this.publicKey = null;
        this.publicKeyHash = null;
        this.address = null;
    }
    isValid() {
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
    static fromMnemonic(mnemonic) {
        if (mnemonic.length != 24)
            return null;
        const secretKey = algorithm_1.Signing.deriveSecretKeyFromMnemonic(mnemonic.join(' '));
        if (!secretKey)
            return null;
        const serialized = algorithm_1.Signing.encodeSecretKey(secretKey);
        if (!serialized)
            return null;
        const result = this.fromSecretKey(serialized);
        if (!result)
            return null;
        result.mnemonic = mnemonic;
        result.type = WalletType.Mnemonic;
        return result;
    }
    static fromSecretKey(secretKey) {
        const result = new WalletKeychain();
        result.type = WalletType.SecretKey;
        result.secretKey = algorithm_1.Signing.decodeSecretKey(secretKey);
        if (!result.secretKey)
            return null;
        result.publicKey = algorithm_1.Signing.derivePublicKey(result.secretKey);
        if (!result.publicKey)
            return null;
        result.publicKeyHash = algorithm_1.Signing.derivePublicKeyHash(result.publicKey);
        if (!result.publicKeyHash)
            return null;
        result.address = algorithm_1.Signing.encodeAddress(result.publicKeyHash);
        return result;
    }
    static fromPublicKey(publicKey) {
        const result = new WalletKeychain();
        result.type = WalletType.PublicKey;
        result.publicKey = algorithm_1.Signing.decodePublicKey(publicKey);
        if (!result.publicKey)
            return null;
        result.publicKeyHash = algorithm_1.Signing.derivePublicKeyHash(result.publicKey);
        if (!result.publicKeyHash)
            return null;
        result.address = algorithm_1.Signing.encodeAddress(result.publicKeyHash);
        return result;
    }
    static fromAddress(address) {
        const result = new WalletKeychain();
        result.type = WalletType.Address;
        result.address = address;
        result.publicKeyHash = algorithm_1.Signing.decodeAddress(result.address);
        if (!result.publicKeyHash)
            return null;
        return result;
    }
}
exports.WalletKeychain = WalletKeychain;
class EventResolver {
    static calculateSummaryState(events) {
        const result = {
            account: {
                balances: {},
                fees: {}
            },
            bridge: {
                policies: {},
                transactions: {},
                accounts: {},
                queues: {},
                balances: {},
                attesters: new Set(),
                participants: new Set(),
                migrations: {}
            },
            witness: {
                accounts: {},
                transactions: {},
                assets: {}
            },
            receipts: {},
            errors: [],
            events: []
        };
        if (!events || !Array.isArray(events))
            return result;
        const isNumber = (v) => typeof v == 'string' && v.startsWith('0x') ? false : bignumber_js_1.default.isBigNumber(v) || new bignumber_js_1.default(v, 10).isFinite();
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
                case types_1.Types.AccountBalance: {
                    if (event.args.length >= 4 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && typeof event.args[1] == 'string' && typeof event.args[2] == 'string' && isNumber(event.args[3])) {
                        const [assetId, from, to, value] = event.args;
                        const fromAddress = algorithm_1.Signing.encodeAddress(new algorithm_1.Pubkeyhash(from)) || from;
                        const toAddress = algorithm_1.Signing.encodeAddress(new algorithm_1.Pubkeyhash(to)) || to;
                        const asset = new algorithm_1.AssetId(assetId);
                        if (!result.account.balances[fromAddress])
                            result.account.balances[fromAddress] = {};
                        if (!result.account.balances[fromAddress][asset.handle])
                            result.account.balances[fromAddress][asset.handle] = { asset: asset, supply: new bignumber_js_1.default(0), reserve: new bignumber_js_1.default(0) };
                        if (!result.account.balances[toAddress])
                            result.account.balances[toAddress] = {};
                        if (!result.account.balances[toAddress][asset.handle])
                            result.account.balances[toAddress][asset.handle] = { asset: asset, supply: new bignumber_js_1.default(0), reserve: new bignumber_js_1.default(0) };
                        const fromState = result.account.balances[fromAddress][asset.handle];
                        fromState.supply = fromState.supply.minus(value);
                        const toState = result.account.balances[toAddress][asset.handle];
                        toState.supply = toState.supply.plus(value);
                        result.events.push({ type: EventType.Transfer, asset: asset, from: fromAddress, to: toAddress, value: new bignumber_js_1.default(value) });
                    }
                    else if (event.args.length >= 4 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && typeof event.args[1] == 'string' && isNumber(event.args[2]) && isNumber(event.args[3])) {
                        const [assetId, owner, supply, reserve] = event.args;
                        const ownerAddress = algorithm_1.Signing.encodeAddress(new algorithm_1.Pubkeyhash(owner)) || owner;
                        const asset = new algorithm_1.AssetId(assetId);
                        if (!result.account.balances[ownerAddress])
                            result.account.balances[ownerAddress] = {};
                        if (!result.account.balances[ownerAddress][asset.handle])
                            result.account.balances[ownerAddress][asset.handle] = { asset: asset, supply: new bignumber_js_1.default(0), reserve: new bignumber_js_1.default(0) };
                        const ownerState = result.account.balances[ownerAddress][asset.handle];
                        ownerState.supply = ownerState.supply.plus(supply);
                        ownerState.reserve = ownerState.reserve.plus(reserve);
                        result.events.push({ type: EventType.TransferIsolated, asset: asset, owner: ownerAddress, supply: new bignumber_js_1.default(supply), reserve: new bignumber_js_1.default(reserve) });
                    }
                    else if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && typeof event.args[1] == 'string' && isNumber(event.args[2])) {
                        const [assetId, owner, fee] = event.args;
                        const ownerAddress = algorithm_1.Signing.encodeAddress(new algorithm_1.Pubkeyhash(owner)) || owner;
                        const asset = new algorithm_1.AssetId(assetId);
                        if (!result.account.balances[ownerAddress])
                            result.account.balances[ownerAddress] = {};
                        if (!result.account.balances[ownerAddress][asset.handle])
                            result.account.balances[ownerAddress][asset.handle] = { asset: asset, supply: new bignumber_js_1.default(0), reserve: new bignumber_js_1.default(0) };
                        if (!result.account.fees[ownerAddress])
                            result.account.fees[ownerAddress] = {};
                        if (!result.account.fees[ownerAddress][asset.handle])
                            result.account.fees[ownerAddress][asset.handle] = { asset: asset, fee: new bignumber_js_1.default(0) };
                        const balanceState = result.account.balances[ownerAddress][asset.handle];
                        const feeState = result.account.fees[ownerAddress][asset.handle];
                        balanceState.supply = balanceState.supply.plus(fee);
                        feeState.fee = feeState.fee.plus(fee);
                        result.events.push({ type: EventType.TransferFee, asset: asset, owner: ownerAddress, fee: new bignumber_js_1.default(fee) });
                    }
                    break;
                }
                case types_1.Types.BridgeInstance: {
                    if (event.args.length < 2 || !(isNumber(event.args[0]) || typeof event.args[0] == 'string') || !(typeof event.args[1] == 'string' || isNumber(event.args[1])))
                        break;
                    const [assetId, bridgeHash] = event.args;
                    const asset = new algorithm_1.AssetId(assetId);
                    const hash = new algorithm_1.Uint256(bridgeHash.toString()).toHex();
                    if (event.args.length == 2) {
                        if (!result.bridge.policies[hash])
                            result.bridge.policies[hash] = {};
                        result.bridge.policies[hash][asset.handle] = { asset: asset };
                        result.events.push({ type: EventType.BridgePolicy, asset: asset, bridgeHash: hash });
                    }
                    else if (event.args.length == 4 && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && event.args[3]) {
                        const nonce = new bignumber_js_1.default(event.args[2].toString());
                        if (!result.bridge.transactions[hash])
                            result.bridge.transactions[hash] = {};
                        result.bridge.transactions[hash][asset.handle] = { asset: asset, nonce: nonce };
                        result.events.push({ type: EventType.BridgeTransaction, asset: asset, bridgeHash: hash, nonce: nonce });
                    }
                    else if (event.args.length == 4 && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && !event.args[3]) {
                        const nonce = new bignumber_js_1.default(event.args[2].toString());
                        if (!result.bridge.accounts[hash])
                            result.bridge.accounts[hash] = {};
                        result.bridge.accounts[hash][asset.handle] = { asset: asset, nonce: nonce };
                        result.events.push({ type: EventType.BridgeAccount, asset: asset, bridgeHash: hash, nonce: nonce });
                    }
                    break;
                }
                case types_1.Types.BridgeQueue: {
                    if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && isNumber(event.args[2])) {
                        const [assetId, bridgeHash, size] = event.args;
                        const asset = new algorithm_1.AssetId(assetId);
                        const hash = new algorithm_1.Uint256(bridgeHash.toString()).toHex();
                        if (!result.bridge.queues[hash])
                            result.bridge.queues[hash] = {};
                        if (!result.bridge.queues[hash][asset.handle])
                            result.bridge.queues[hash][asset.handle] = { asset: asset, size: new bignumber_js_1.default(size) };
                        else
                            result.bridge.queues[hash][asset.handle].size = new bignumber_js_1.default(size);
                        result.events.push({ type: EventType.BridgeQueue, asset: asset, bridgeHash: hash, size: new bignumber_js_1.default(size) });
                    }
                    break;
                }
                case types_1.Types.BridgeBalance: {
                    if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && isNumber(event.args[2])) {
                        const [assetId, bridgeHash, value] = event.args;
                        const asset = new algorithm_1.AssetId(assetId);
                        const hash = new algorithm_1.Uint256(bridgeHash.toString()).toHex();
                        if (!result.bridge.balances[hash])
                            result.bridge.balances[hash] = {};
                        if (!result.bridge.balances[hash][asset.handle])
                            result.bridge.balances[hash][asset.handle] = { asset: asset, supply: new bignumber_js_1.default(0) };
                        const state = result.bridge.balances[hash][asset.handle];
                        state.supply = state.supply.plus(value);
                        result.events.push({ type: EventType.BridgeTransfer, asset: asset, bridgeHash: hash, value: new bignumber_js_1.default(value) });
                    }
                    break;
                }
                case types_1.Types.WitnessAccount: {
                    if (event.args.length >= 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && isNumber(event.args[1])) {
                        const [assetId, addressPurpose, addressAliases] = [event.args[0], event.args[1], event.args.slice(2)];
                        const asset = new algorithm_1.AssetId(assetId);
                        let purpose;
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
                case types_1.Types.WitnessTransaction: {
                    if (event.args.length == 2 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string')) {
                        const [assetId, stateHash] = event.args;
                        const asset = new algorithm_1.AssetId(assetId);
                        const hash = new algorithm_1.Uint256(stateHash.toString()).toHex();
                        if (result.witness.transactions[asset.handle] != null)
                            result.witness.transactions[asset.handle].stateHashes.push(hash);
                        else
                            result.witness.transactions[asset.handle] = { asset: asset, stateHashes: [hash] };
                        result.events.push({ type: EventType.WitnessTransaction, asset: asset, stateHash: hash });
                    }
                    break;
                }
                case types_1.Types.WitnessAsset: {
                    if (event.args.length == 2 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string')) {
                        const [assetId, stateHash] = event.args;
                        const asset = new algorithm_1.AssetId(assetId);
                        const hash = new algorithm_1.Uint256(stateHash.toString()).toHex();
                        if (result.witness.assets[asset.handle] != null)
                            result.witness.assets[asset.handle].stateHashes.push(hash);
                        else
                            result.witness.assets[asset.handle] = { asset: asset, stateHashes: [hash] };
                        result.events.push({ type: EventType.WitnessAsset, asset: asset, stateHash: hash });
                    }
                    break;
                }
                case types_1.Types.Call: {
                    if (event.args.length == 4 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && new algorithm_1.Uint256(event.args[0]).toInteger() == types_1.Types.Route && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && typeof event.args[3] == 'string') {
                        const [_, bridgeHash, assetId, routingAddress] = event.args;
                        result.events.push({ type: EventType.CallLink, bridgeHash: bridgeHash.toString(), asset: new algorithm_1.AssetId(assetId), routingAddress: routingAddress.toString() });
                    }
                    else if (event.args.length == 5 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && new algorithm_1.Uint256(event.args[0]).toInteger() == types_1.Types.Withdraw && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && (isNumber(event.args[2]) || typeof event.args[2] == 'string') && typeof event.args[3] == 'string' && (isNumber(event.args[4]) || typeof event.args[4] == 'string')) {
                        const [_, bridgeHash, assetId, routingAddress, value] = event.args;
                        result.events.push({ type: EventType.CallSend, bridgeHash: bridgeHash.toString(), asset: new algorithm_1.AssetId(assetId), routingAddress: routingAddress.toString(), value: new bignumber_js_1.default(value.toString()) });
                    }
                    break;
                }
                case types_1.Types.Rollup: {
                    if (event.args.length == 3 && (isNumber(event.args[0]) || typeof event.args[0] == 'string') && (isNumber(event.args[1]) || typeof event.args[1] == 'string') && (isNumber(event.args[2]) || typeof event.args[2] == 'string')) {
                        const [transactionHash, index, relativeGasUse] = event.args;
                        result.receipts[new algorithm_1.Uint256(transactionHash.toString()).toHex()] = {
                            executionIndex: new bignumber_js_1.default(index).toNumber(),
                            relativeGasUse: new bignumber_js_1.default(relativeGasUse.toString()),
                        };
                        result.events.push({ type: EventType.RollupReceipt, transactionHash: transactionHash, executionIndex: new bignumber_js_1.default(index), relativeGasUse: new bignumber_js_1.default(relativeGasUse.toString()) });
                    }
                    break;
                }
                case types_1.Types.Route:
                case types_1.Types.Withdraw: {
                    if (event.args.length == 1 && typeof event.args[0] == 'string') {
                        const [owner] = event.args;
                        const ownerAddress = algorithm_1.Signing.encodeAddress(new algorithm_1.Pubkeyhash(owner)) || owner;
                        if (!result.bridge.attesters.size && !result.bridge.participants.size) {
                            result.bridge.attesters.add(ownerAddress);
                            result.events.push({ type: EventType.BridgeAttester, owner: ownerAddress });
                        }
                        else {
                            result.bridge.participants.add(ownerAddress);
                            result.events.push({ type: EventType.BridgeParticipant, owner: ownerAddress });
                        }
                    }
                    break;
                }
                case types_1.Types.Setup: {
                    if (event.args.length == 2 && typeof event.args[0] == 'boolean' && typeof event.args[1] == 'string') {
                        const [selfMigration, owner] = event.args;
                        const ownerAddress = algorithm_1.Signing.encodeAddress(new algorithm_1.Pubkeyhash(owner)) || owner;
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
    static calculateAssetRecords(data) {
        const result = {};
        for (let i = 0; i < data.length; i++) {
            const item = data[i];
            const assetId = item.asset != null && (bignumber_js_1.default.isBigNumber(item.asset.id) || typeof item.asset.id == 'string') ? item.asset.id : null;
            const assetHandle = assetId != null ? new algorithm_1.AssetId(assetId).handle || '' : '';
            if (!result[assetHandle])
                result[assetHandle] = [item];
            else
                result[assetHandle].push(item);
        }
        return result;
    }
    static isSummaryStateEmpty(state, address) {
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
        }
        else {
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
exports.EventResolver = EventResolver;
class RPC {
    static resetTopics() {
        this.topics.id = '';
        this.topics.blocks = undefined;
        this.topics.transactions = undefined;
        this.topics.addresses = [];
    }
    static fetchData(data) {
        if (!data.error)
            return this.fetchObject(data.result);
        const message = data.error.message ? data.error.message : '';
        const code = data.error.code ? data.error.code.toString() : '0';
        const hash = algorithm_1.ByteUtil.uint8ArrayToHexString(algorithm_1.Hashing.hash160(algorithm_1.ByteUtil.byteStringToUint8Array(message + ' / ' + code)));
        return new Error(`${message} — E${hash.substring(0, 8).toUpperCase()}`);
    }
    static fetchResult(hash, data) {
        if (!data || Array.isArray(data) || data.result === undefined) {
            return undefined;
        }
        else if (this.onCacheStore != null && hash != null && data.error == null)
            this.onCacheStore(hash, data.result);
        return this.fetchData(data);
    }
    static fetchObject(data) {
        if (typeof data == 'string') {
            try {
                if (!data.startsWith('0x')) {
                    const numeric = new bignumber_js_1.default(data, 10).dp(18);
                    if (data.startsWith(algorithm_1.ByteUtil.bigNumberToString(numeric)) || data.startsWith(numeric.toExponential()))
                        return numeric;
                }
            }
            catch { }
        }
        else if (typeof data == 'number') {
            return new bignumber_js_1.default(data);
        }
        else if (typeof data == 'object') {
            for (let key in data) {
                data[key] = this.fetchObject(data[key]);
            }
        }
        else if (Array.isArray(data)) {
            for (let i = 0; i < data.length; i++) {
                data[i] = this.fetchObject(data[i]);
            }
        }
        return data;
    }
    static async fetch(policy, method, args, preflightCache) {
        if (this.forcePolicy != null) {
            policy = this.forcePolicy;
            this.forcePolicy = null;
        }
        const hash = algorithm_1.ByteUtil.uint8ArrayToHexString(algorithm_1.Hashing.hash512(algorithm_1.ByteUtil.utf8StringToUint8Array(JSON.stringify([method, args || []]))));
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
            const data = await new Promise((resolve, reject) => {
                const context = { method: method, resolve: (_) => { } };
                const timeout = setTimeout(() => context.resolve(new Error('connection timed out')), WEBSOCKET_TIMEOUT);
                context.resolve = (data) => {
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
        }
        catch (exception) {
            if (this.onNodeMessage)
                this.onNodeMessage(method, { args: body, error: exception }, content.length);
        }
        if (result !== undefined) {
            if (result instanceof Error)
                throw result;
            return result;
        }
        else if (this.onCacheLoad != null) {
            let cache = this.onCacheLoad(hash);
            cache = (cache instanceof Promise ? await cache : cache);
            if (cache != null)
                return this.fetchObject(cache);
        }
        return null;
    }
    static async fetchAll(callback) {
        const count = 48;
        let result = [];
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
            }
            catch (exception) {
                if (result.length > 0)
                    break;
                throw exception;
            }
        }
        return result;
    }
    static connectSocket() {
        return new Promise((resolve) => {
            if (!this.socket) {
                this.awaitables.push(resolve);
                if (this.awaitables.length == 1)
                    this.connectSocketInternal();
            }
            else {
                resolve(true);
            }
        });
    }
    static async connectSocketInternal() {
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
            const connection = await new Promise((resolve, reject) => {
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
                    const data = JSON.parse(message);
                    if (data != null && typeof data.id != 'undefined') {
                        if (typeof data.notification == 'object') {
                            const notification = data.notification;
                            if (notification != null && typeof notification.type == 'string' && typeof notification.result != 'undefined') {
                                if (this.onNodeEvent)
                                    this.onNodeEvent(notification);
                            }
                        }
                        else if (typeof data.result != 'undefined' && data.id != null) {
                            const response = this.requests.pending.get(data.id.toString());
                            if (response != null)
                                response.resolve([data, message.length]);
                        }
                    }
                }
                catch { }
            };
            this.socket.onclose = () => {
                this.disconnectSocket();
                this.connectSocket();
            };
            this.status = ValidatorStatus.Online;
        }
        catch (exception) {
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
    static async disconnectSocket() {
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
    static applyValidator(validator) {
        this.validator = validator;
        this.status = ValidatorStatus.Unknown;
        if (this.onValidatorStore)
            this.onValidatorStore(validator);
    }
    static applyImplementation(implementation) {
        this.onNodeEvent = implementation.onNodeEvent || null;
        this.onNodeMessage = implementation.onNodeMessage || null;
        this.onValidatorStore = implementation.onValidatorStore || null;
        this.onValidatorLoad = implementation.onValidatorLoad || null;
        this.onCacheStore = implementation.onCacheStore || null;
        this.onCacheLoad = implementation.onCacheLoad || null;
        this.onCacheKeys = implementation.onCacheKeys || null;
    }
    static requiresSecureTransport(address) {
        if (address == 'localhost')
            return false;
        else if (typeof window != 'undefined' && window?.location?.protocol == 'https:')
            return true;
        const ipv4Pattern = /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
        const ipv6Pattern = /^(?:[A-Fa-f0-9]{1,4}:){7}[A-Fa-f0-9]{1,4}$/;
        return !ipv4Pattern.test(address) && !ipv6Pattern.test(address);
    }
    static async clearCache() {
        if (this.onCacheKeys != null && this.onCacheStore != null) {
            let keys = this.onCacheKeys();
            keys = (keys instanceof Promise ? await keys : keys);
            for (let key in keys) {
                this.onCacheStore(keys[key]);
            }
        }
    }
    static forcedPolicy(policy, callback) {
        this.forcePolicy = policy;
        return callback();
    }
    static decodeTransaction(hexMessage) {
        return this.fetch('cache', 'decodetransaction', [hexMessage]);
    }
    static simulateTransaction(hexMessage) {
        return this.fetch('no-cache', 'simulatetransaction', [hexMessage]);
    }
    static submitTransaction(hexMessage) {
        return this.fetch('no-cache', 'submittransaction', [hexMessage]);
    }
    static callTransaction(asset, fromAddress, toAddress, method, args) {
        return this.fetch('no-cache', 'calltransaction', [asset.handle, fromAddress, toAddress, method, ...args]);
    }
    static estimateBridgeFee(asset, amount) {
        return this.fetch('no-cache', 'estimatebridgefee', amount != null && amount.length > 0 ? [asset.handle, amount] : [asset.handle]).then((result) => {
            if (Array.isArray(result?.quotes)) {
                for (let i = 0; i < result.quotes.length; i++) {
                    result.quotes[i].asset = new algorithm_1.AssetId(result.quotes[i].asset?.id);
                }
            }
            return result;
        });
    }
    static async subscribeTopics(addresses, blocks, transactions) {
        const topics = [addresses.join(','), blocks, transactions].filter((v) => v !== undefined);
        const id = topics.join(',');
        if (id == this.topics.id)
            return 0;
        const result = await this.fetch('no-cache', 'subscribe', topics);
        this.topics.id = id;
        this.topics.blocks = blocks;
        this.topics.transactions = transactions;
        this.topics.addresses = addresses;
        return result;
    }
    static async unsubscribeTopics() {
        if (this.topics.id.length > 0) {
            await this.fetch('no-cache', 'unsubscribe');
            this.resetTopics();
        }
    }
    static getWallet() {
        return this.fetch('no-cache', 'getwallet');
    }
    static getBlockchains() {
        return this.fetch('cache', 'getblockchains', []);
    }
    static getBestBridgeInstancesBySecurity(asset, offset, count) {
        return this.fetch('no-cache', 'getbestbridgeinstancesbysecurity', [asset.handle, offset, count]);
    }
    static getBestBridgeInstancesByBalance(asset, offset, count) {
        return this.fetch('no-cache', 'getbestbridgeinstancesbybalance', [asset.handle, offset, count]);
    }
    static getNextAccountNonce(address) {
        return this.fetch('no-cache', 'getnextaccountnonce', [address]);
    }
    static getWitnessProgram(hashcode) {
        return this.fetch('cache', 'getwitnessprogram', [hashcode]);
    }
    static getAccountProgram(address) {
        return this.fetch('cache', 'getaccountprogram', [address]);
    }
    static getAccountBalance(address, asset) {
        return this.fetch('no-cache', 'getaccountbalance', [address, asset.handle]);
    }
    static getAccountBalances(address, offset, count) {
        return this.fetch('no-cache', 'getaccountbalances', [address, offset, count]);
    }
    static getValidatorProduction(address) {
        return this.fetch('no-cache', 'getvalidatorproduction', [address]);
    }
    static getValidatorProductionWithRewards(address) {
        return this.fetch('no-cache', 'getvalidatorproductionwithrewards', [address]);
    }
    static getValidatorParticipation(address) {
        return this.fetch('no-cache', 'getvalidatorparticipation', [address]);
    }
    static getValidatorParticipationWithRewards(address) {
        return this.fetch('no-cache', 'getvalidatorparticipationwithrewards', [address]);
    }
    static getValidatorAttestations(address, offset, count) {
        return this.fetch('no-cache', 'getvalidatorattestations', [address, offset, count]);
    }
    static getValidatorAttestationsWithRewards(address) {
        return this.fetch('no-cache', 'getvalidatorattestationswithrewards', [address]);
    }
    static getBridgeBalances(address, offset, count) {
        return this.fetch('no-cache', 'getbridgebalances', [address, offset, count]);
    }
    static getWitnessAccount(address, asset, walletAddress) {
        return this.fetch('no-cache', 'getwitnessaccount', [address, asset.handle, walletAddress]);
    }
    static getWitnessAccounts(address, offset, count) {
        return this.fetch('no-cache', 'getwitnessaccounts', [address, offset, count]);
    }
    static getWitnessAccountsByPurpose(address, purpose, offset, count) {
        return this.fetch('no-cache', 'getwitnessaccountsbypurpose', [address, purpose, offset, count]);
    }
    static getMempoolTransactionsByOwner(address, offset, count, direction, unrolling) {
        const args = [address, offset, count];
        if (direction != null)
            args.push(direction);
        if (unrolling != null)
            args.push(unrolling);
        return this.fetch('no-cache', 'getmempooltransactionsbyowner', args);
    }
    static getBlockTransactionsByHash(hash, unrolling) {
        return this.fetch('cache', 'getblocktransactionsbyhash', unrolling != null ? [hash, unrolling] : [hash]);
    }
    static getBlockTransactionsByNumber(number, unrolling) {
        return this.fetch('cache', 'getblocktransactionsbynumber', unrolling != null ? [number, unrolling] : [number]);
    }
    static getFinalizedTransactions(offset, count, unrolling) {
        return this.fetch('no-cache', 'getfinalizedtransactions', unrolling ? [offset, count, unrolling] : [offset, count]);
    }
    static getTransactionsByOwner(address, offset, count, direction, unrolling) {
        const args = [Array.isArray(address) ? address.join(',') : address, offset, count];
        if (direction != null)
            args.push(direction);
        if (unrolling != null)
            args.push(unrolling);
        return this.fetch('no-cache', 'gettransactionsbyowner', args);
    }
    static getTransactionsByHash(hash, unrolling) {
        return this.fetch('cache', 'gettransactionsbyhash', unrolling != null ? [hash, unrolling] : [hash]);
    }
    static getTransactionByHash(hash, unrolling) {
        return this.fetch('cache', 'gettransactionbyhash', unrolling != null ? [hash, unrolling] : [hash]);
    }
    static getMempoolPreattestations(offset, count, filters) {
        return this.fetch('no-cache', 'getmempoolpreattestations', filters ? [offset, count, filters.transactionId || '', filters.addresses.join(','), filters.memoAccount || ''] : [offset, count]);
    }
    static getMempoolTransactionByHash(hash) {
        return this.fetch('cache', 'getmempooltransactionbyhash', [hash]);
    }
    static getWitnessAsset(asset) {
        return this.fetch('cache', 'getwitnessasset', [asset.handle]);
    }
    static getAssetHolders(asset, filter) {
        return this.fetch('no-cache', 'getassetholders', [asset.handle, filter]);
    }
    static getBlocks(number, count) {
        return this.fetch('cache', 'getblocks', [number, count]);
    }
    static getBlockByNumber(number, unrolling) {
        return this.fetch('cache', 'getblockbynumber', unrolling != null ? [number, unrolling] : [number]);
    }
    static getBlockByHash(hash, unrolling) {
        return this.fetch('cache', 'getblockbyhash', unrolling != null ? [hash, unrolling] : [hash]);
    }
    static getBlockTipNumber() {
        return this.fetch('no-cache', 'getblocktipnumber', []);
    }
    static getBlockTipHash() {
        return this.fetch('no-cache', 'getblocktiphash', []);
    }
    static getGasPrice(asset, percentile) {
        return this.fetch('no-cache', 'getgasprice', percentile != null ? [asset.handle, percentile] : [asset.handle]);
    }
}
exports.RPC = RPC;
RPC.validator = 'p2p.tangent.cash';
RPC.status = ValidatorStatus.Unknown;
RPC.requests = {
    pending: new Map(),
    count: 0
};
RPC.topics = {
    id: '',
    blocks: undefined,
    transactions: undefined,
    addresses: []
};
RPC.awaitables = [];
RPC.socket = null;
RPC.forcePolicy = null;
RPC.onNodeEvent = null;
RPC.onNodeMessage = null;
RPC.onValidatorStore = null;
RPC.onValidatorLoad = null;
RPC.onCacheStore = null;
RPC.onCacheLoad = null;
RPC.onCacheKeys = null;
