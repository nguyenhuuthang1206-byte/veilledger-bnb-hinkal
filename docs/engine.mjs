/**
 * VeilLedger Core Engine (Pure ESM, zero browser-only globals)
 * Shared by GitHub Pages UI, CLI policy gate, and automated tests.
 * Targets BNB Smart Chain Mainnet (chainId: 56) & @hinkal/mcp v0.0.8.
 */

export const BSC_CHAIN_ID = 56;

export const BSC_RPC_ENDPOINTS = [
  'https://bsc-dataseed.binance.org/',
  'https://bsc-dataseed1.defibit.io/',
  'https://bsc-rpc.publicnode.com'
];

export const HINKAL_BSC_CONTRACTS = [
  {
    name: 'Hinkal.sol',
    role: 'Core Shielded Pool & Groth16 Verifier',
    address: '0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4',
    expectedMinBytes: 15000
  },
  {
    name: 'HinkalHelper.sol',
    role: 'Relayer & Access Screening Helper',
    address: '0x22EC8949E47795E01A8e42D60f7681075071fD95',
    expectedMinBytes: 8000
  },
  {
    name: 'HinkalWrapper.sol',
    role: 'Shielded DeFi Action Wrapper',
    address: '0x0fAb8C78cC588D2dc2B96971685747FC980c08fb',
    expectedMinBytes: 3000
  },
  {
    name: 'HinkalWallet.sol',
    role: 'Shielded Smart Wallet Entry',
    address: '0xb34e79F356aBd059DF1B1ef0A136Db65f6659e49',
    expectedMinBytes: 2000
  }
];

export const BSC_TOKENS = {
  USDT: {
    symbol: 'USDT',
    name: 'Tether USD (BEP-20)',
    address: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 18,
    usdPrice: 1.0
  },
  USDC: {
    symbol: 'USDC',
    name: 'USD Coin (BEP-20)',
    address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
    decimals: 18,
    usdPrice: 1.0
  },
  WBNB: {
    symbol: 'WBNB',
    name: 'Wrapped BNB',
    address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
    decimals: 18,
    usdPrice: 640.0
  },
  FDUSD: {
    symbol: 'FDUSD',
    name: 'First Digital USD',
    address: '0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409',
    decimals: 18,
    usdPrice: 1.0
  }
};

export const HINKAL_MCP_ACTIONS = {
  deposit: {
    tool: 'deposit',
    label: 'Shield Deposit',
    flow: 'Public -> Private',
    protocolFeeBps: 0,
    estimatedGas: 265000,
    requiredParams: ['chainId', 'tokenAddress', 'amount']
  },
  private_transfer: {
    tool: 'private_transfer',
    label: 'Private Transfer',
    flow: 'Private -> Private',
    protocolFeeBps: 15,
    estimatedGas: 310000,
    requiredParams: ['chainId', 'tokenAddress', 'amount', 'recipient']
  },
  private_send: {
    tool: 'private_send',
    label: 'Batch Private Send',
    flow: 'Private -> Public (Unlinkable)',
    protocolFeeBps: 25,
    estimatedGas: 420000,
    requiredParams: ['chainId', 'tokenAddress', 'recipients']
  },
  withdraw: {
    tool: 'withdraw',
    label: 'Shielded Withdraw',
    flow: 'Private -> Public',
    protocolFeeBps: 20,
    estimatedGas: 340000,
    requiredParams: ['chainId', 'tokenAddress', 'amount', 'toAddress']
  },
  private_swap: {
    tool: 'private_swap',
    label: 'Private Swap',
    flow: 'Shielded In-Pool Swap',
    protocolFeeBps: 30,
    estimatedGas: 480000,
    requiredParams: ['chainId', 'fromToken', 'toToken', 'amount']
  },
  complete_x402_request: {
    tool: 'complete_x402_request',
    label: 'x402 Private API Pay',
    flow: 'Private Temp Wallet -> 402 Resource',
    protocolFeeBps: 20,
    estimatedGas: 290000,
    requiredParams: ['url', 'maxAmount', 'chainId', 'source']
  }
};

export const DEFAULT_POLICY = {
  maxPerTxUsd: 2500,
  dailyLimitUsd: 10000,
  spentTodayUsd: 1450,
  escalateThresholdUsd: 1800,
  allowlistedTokens: ['USDT', 'USDC', 'WBNB', 'FDUSD'],
  requirePrivateX402: true,
  maxSlippagePct: 1.5,
  blockedAddresses: [
    '0x000000000000000000000000000000000000dead',
    '0x0000000000000000000000000000000000000000',
    '0x8589427373d6d84e98730d7795d8f6f8731fda16'
  ]
};

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

export function isValidEvmAddress(addr) {
  return typeof addr === 'string' && EVM_ADDRESS_RE.test(addr.trim());
}

export function normalizeAddress(addr) {
  return typeof addr === 'string' ? addr.trim().toLowerCase() : '';
}

export function redactAddress(addr) {
  if (!addr || typeof addr !== 'string' || addr.length < 12) return 'redacted';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function estimateCost({ action, tokenSymbol, amount, gasPriceGwei = 1.0 }) {
  const spec = HINKAL_MCP_ACTIONS[action];
  const token = BSC_TOKENS[tokenSymbol] || BSC_TOKENS.USDT;
  if (!spec) throw new Error(`Unsupported action: ${action}`);
  const numericAmount = Number(amount);
  const safeAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;
  const usdValue = safeAmount * token.usdPrice;
  const protocolFeeToken = (safeAmount * spec.protocolFeeBps) / 10000;
  const protocolFeeUsd = (usdValue * spec.protocolFeeBps) / 10000;
  const gasBnb = (spec.estimatedGas * gasPriceGwei) / 1e9;
  const gasUsd = gasBnb * BSC_TOKENS.WBNB.usdPrice;

  return {
    action,
    flow: spec.flow,
    tokenSymbol: token.symbol,
    amount: safeAmount,
    usdValue: Number(usdValue.toFixed(2)),
    protocolFeeBps: spec.protocolFeeBps,
    protocolFeeToken: Number(protocolFeeToken.toFixed(6)),
    protocolFeeUsd: Number(protocolFeeUsd.toFixed(4)),
    estimatedGas: spec.estimatedGas,
    gasPriceGwei: Number(gasPriceGwei.toFixed(3)),
    gasBnb: Number(gasBnb.toFixed(6)),
    gasUsd: Number(gasUsd.toFixed(4)),
    totalCostUsd: Number((protocolFeeUsd + gasUsd).toFixed(4))
  };
}

/**
 * Evaluates a proposed @hinkal/mcp action against deterministic treasury guardrails.
 * Returns status: 'PASS' | 'REVIEW' | 'BLOCKED', reasons[], normalized MCP JSON-RPC payload, and cost breakdown.
 */
export function evaluatePolicy(request, policy = DEFAULT_POLICY) {
  const reasons = [];
  const warnings = [];
  const action = request?.action;
  const spec = HINKAL_MCP_ACTIONS[action];

  if (!spec) {
    return {
      status: 'BLOCKED',
      code: 'UNSUPPORTED_ACTION',
      reasons: [`Action "${action}" is not in the approved @hinkal/mcp policy catalog.`],
      warnings: [],
      mcpPayload: null,
      cost: null
    };
  }

  const tokenSymbol = (request.tokenSymbol || 'USDT').toUpperCase();
  const token = BSC_TOKENS[tokenSymbol];
  if (!token) {
    reasons.push(`Token "${tokenSymbol}" is not a verified BEP-20 asset in VeilLedger.`);
  } else if (!policy.allowlistedTokens.includes(tokenSymbol)) {
    reasons.push(`Token ${tokenSymbol} is not in the treasury allowlist (${policy.allowlistedTokens.join(', ')}).`);
  }

  let totalAmount = Number(request.amount);
  const blockedSet = new Set((policy.blockedAddresses || []).map(normalizeAddress));
  const recipientsChecked = [];

  if (action === 'private_send') {
    const list = Array.isArray(request.recipients) ? request.recipients : [];
    if (list.length === 0) {
      reasons.push('Batch private_send requires at least 1 recipient.');
    }
    let sum = 0;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const amt = Number(r?.amount);
      if (!isValidEvmAddress(r?.address)) {
        reasons.push(`Recipient #${i + 1} has an invalid EVM address.`);
      } else if (blockedSet.has(normalizeAddress(r.address))) {
        reasons.push(`Recipient #${i + 1} (${redactAddress(r.address)}) matched compliance blocklist.`);
      }
      if (!Number.isFinite(amt) || amt <= 0) {
        reasons.push(`Recipient #${i + 1} amount must be > 0.`);
      } else {
        sum += amt;
      }
      recipientsChecked.push({ address: r?.address || '', amount: amt });
    }
    totalAmount = sum;
  } else {
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      reasons.push('Amount must be a positive number.');
    }
  }

  if (action === 'withdraw') {
    if (!isValidEvmAddress(request.toAddress)) {
      reasons.push('Withdraw requires a valid destination EVM address (0x...).');
    } else if (blockedSet.has(normalizeAddress(request.toAddress))) {
      reasons.push(`Destination ${redactAddress(request.toAddress)} matched compliance blocklist.`);
    }
  }

  if (action === 'private_transfer') {
    const rec = (request.recipient || '').trim();
    if (!rec || rec.length < 10) {
      reasons.push('Private transfer requires a Hinkal shielded recipient address or public key.');
    } else if (blockedSet.has(normalizeAddress(rec))) {
      reasons.push(`Recipient ${redactAddress(rec)} matched compliance blocklist.`);
    }
  }

  if (action === 'private_swap') {
    const toSymbol = (request.toTokenSymbol || '').toUpperCase();
    const toToken = BSC_TOKENS[toSymbol];
    if (!toToken) {
      reasons.push(`Destination swap token "${toSymbol}" is not verified on BSC.`);
    } else if (toSymbol === tokenSymbol) {
      reasons.push('Swap source and destination tokens must differ.');
    }
    const slip = Number(request.slippagePercentage ?? 0.5);
    if (!Number.isFinite(slip) || slip <= 0 || slip > policy.maxSlippagePct) {
      reasons.push(`Slippage ${slip}% exceeds policy ceiling (${policy.maxSlippagePct}%).`);
    }
  }

  if (action === 'complete_x402_request') {
    const url = (request.url || '').trim();
    if (!url.startsWith('https://')) {
      reasons.push('x402 paid API URL must use HTTPS.');
    }
    const source = request.source || 'private';
    if (policy.requirePrivateX402 && source !== 'private') {
      reasons.push('Treasury policy requires x402 payments to settle via private temporary wallet (source: "private").');
    }
  }

  const cost = token
    ? estimateCost({
        action,
        tokenSymbol,
        amount: totalAmount,
        gasPriceGwei: Number(request.gasPriceGwei) || 1.0
      })
    : null;

  if (cost) {
    if (cost.usdValue > policy.maxPerTxUsd) {
      reasons.push(`Order value $${cost.usdValue.toFixed(2)} exceeds per-tx cap ($${policy.maxPerTxUsd.toFixed(2)}).`);
    }
    const projectedDaily = policy.spentTodayUsd + cost.usdValue;
    if (projectedDaily > policy.dailyLimitUsd) {
      reasons.push(
        `Projected daily spend $${projectedDaily.toFixed(2)} exceeds 24h cap ($${policy.dailyLimitUsd.toFixed(2)}).`
      );
    }
    if (reasons.length === 0 && cost.usdValue >= policy.escalateThresholdUsd) {
      warnings.push(
        `Order value $${cost.usdValue.toFixed(2)} crosses dual-approval threshold ($${policy.escalateThresholdUsd.toFixed(2)}).`
      );
    }
  }

  const mcpPayload = buildMcpPayload(request, token, totalAmount);

  let status = 'PASS';
  let code = 'POLICY_APPROVED';
  if (reasons.length > 0) {
    status = 'BLOCKED';
    code = 'POLICY_VIOLATION';
  } else if (warnings.length > 0) {
    status = 'REVIEW';
    code = 'DUAL_APPROVAL_REQUIRED';
  }

  return {
    status,
    code,
    reasons,
    warnings,
    cost,
    mcpPayload
  };
}

export function buildMcpPayload(request, token, totalAmount) {
  const action = request.action;
  const addr = token ? token.address : '';
  const amtStr = String(Number.isFinite(totalAmount) ? totalAmount : 0);

  let args = {};
  switch (action) {
    case 'deposit':
      args = { chainId: BSC_CHAIN_ID, tokenAddress: addr, amount: amtStr };
      break;
    case 'withdraw':
      args = { chainId: BSC_CHAIN_ID, tokenAddress: addr, amount: amtStr, toAddress: (request.toAddress || '').trim() };
      break;
    case 'private_transfer':
      args = { chainId: BSC_CHAIN_ID, tokenAddress: addr, amount: amtStr, recipient: (request.recipient || '').trim() };
      break;
    case 'private_send':
      args = {
        chainId: BSC_CHAIN_ID,
        tokenAddress: addr,
        recipients: (request.recipients || []).map(r => ({
          address: (r.address || '').trim(),
          amount: String(r.amount)
        }))
      };
      break;
    case 'private_swap': {
      const toToken = BSC_TOKENS[(request.toTokenSymbol || 'USDC').toUpperCase()];
      args = {
        chainId: BSC_CHAIN_ID,
        fromToken: addr,
        toToken: toToken ? toToken.address : '',
        amount: amtStr,
        slippagePercentage: Number(request.slippagePercentage ?? 0.5)
      };
      break;
    }
    case 'complete_x402_request':
      args = {
        url: (request.url || '').trim(),
        method: request.method || 'GET',
        maxAmount: amtStr,
        chainId: BSC_CHAIN_ID,
        source: request.source || 'private'
      };
      break;
    default:
      args = {};
  }

  return {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: action,
      arguments: args
    }
  };
}

/**
 * Deterministic SHA-256 hex digest (works in both Node 18+ and modern browsers via SubtleCrypto).
 */
export async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Builds a Selective Disclosure Audit Receipt for compliance / DAO treasury review.
 * Counterparty addresses are redacted unless auditorScope === 'full_view_key'.
 */
export async function createAuditReceipt({ evaluation, request, auditorScope = 'redacted_compliance', timestamp }) {
  const ts = timestamp || new Date().toISOString();
  let rawCounterparty = 'self-shielded';
  let disclosedCounterparty = 'self-shielded';

  if (request.action === 'withdraw') {
    rawCounterparty = request.toAddress || 'unknown';
    disclosedCounterparty = auditorScope === 'full_view_key' ? rawCounterparty : redactAddress(rawCounterparty);
  } else if (request.action === 'private_transfer') {
    rawCounterparty = request.recipient || 'unknown';
    disclosedCounterparty = auditorScope === 'full_view_key' ? rawCounterparty : redactAddress(rawCounterparty);
  } else if (request.action === 'private_send' && Array.isArray(request.recipients)) {
    rawCounterparty = request.recipients.map(r => r.address).join(',');
    disclosedCounterparty =
      auditorScope === 'full_view_key'
        ? rawCounterparty
        : `${request.recipients.length} recipients (${request.recipients.map(r => redactAddress(r.address)).join(', ')})`;
  } else if (request.action === 'private_swap') {
    rawCounterparty = `${(request.tokenSymbol || 'USDT').toUpperCase()}->${(request.toTokenSymbol || 'USDC').toUpperCase()}`;
    disclosedCounterparty = rawCounterparty;
  } else if (request.action === 'complete_x402_request') {
    rawCounterparty = request.url || 'https://redacted.local';
    if (auditorScope === 'full_view_key') {
      disclosedCounterparty = rawCounterparty;
    } else {
      try {
        disclosedCounterparty = new URL(rawCounterparty).hostname;
      } catch {
        disclosedCounterparty = 'redacted-host';
      }
    }
  }

  const canonical = JSON.stringify({
    protocol: 'Hinkal-BSC-56',
    mcpVersion: '@hinkal/mcp@0.0.8',
    timestamp: ts,
    action: request.action,
    status: evaluation.status,
    token: evaluation.cost?.tokenSymbol || request.tokenSymbol,
    amount: evaluation.cost?.amount ?? 0,
    usdValue: evaluation.cost?.usdValue ?? 0,
    counterpartyRaw: rawCounterparty
  });

  const commitmentHash = '0x' + (await sha256Hex(canonical));

  return {
    receiptId: `VL-${commitmentHash.slice(2, 10).toUpperCase()}`,
    timestamp: ts,
    chainId: BSC_CHAIN_ID,
    hinkalContract: HINKAL_BSC_CONTRACTS[0].address,
    action: request.action,
    flow: evaluation.cost?.flow || 'Unknown',
    status: evaluation.status,
    token: evaluation.cost?.tokenSymbol || request.tokenSymbol,
    amount: evaluation.cost?.amount ?? 0,
    usdValue: evaluation.cost?.usdValue ?? 0,
    protocolFeeUsd: evaluation.cost?.protocolFeeUsd ?? 0,
    gasUsd: evaluation.cost?.gasUsd ?? 0,
    auditorScope,
    counterparty: disclosedCounterparty,
    commitmentHash,
    mcpTool: evaluation.mcpPayload?.params?.name || request.action
  };
}

export function receiptsToCsv(receipts) {
  const headers = [
    'receiptId',
    'timestamp',
    'chainId',
    'action',
    'status',
    'token',
    'amount',
    'usdValue',
    'protocolFeeUsd',
    'gasUsd',
    'auditorScope',
    'counterparty',
    'commitmentHash'
  ];
  const escape = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = receipts.map(r => headers.map(h => escape(r[h])).join(','));
  return [headers.join(','), ...rows].join('\n');
}
