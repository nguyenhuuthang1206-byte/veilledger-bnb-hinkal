import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BSC_CHAIN_ID,
  HINKAL_BSC_CONTRACTS,
  BSC_TOKENS,
  DEFAULT_POLICY,
  isValidEvmAddress,
  redactAddress,
  estimateCost,
  evaluatePolicy,
  createAuditReceipt,
  receiptsToCsv
} from '../docs/engine.mjs';

const VALID_ADDR_1 = '0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064';
const VALID_ADDR_2 = '0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4';
const BLOCKED_ADDR = '0x000000000000000000000000000000000000dead';

test('Registry contains 4 verified Hinkal BSC Mainnet contracts and 4 BEP-20 tokens', () => {
  assert.equal(BSC_CHAIN_ID, 56);
  assert.equal(HINKAL_BSC_CONTRACTS.length, 4);
  for (const c of HINKAL_BSC_CONTRACTS) {
    assert.ok(isValidEvmAddress(c.address), `Invalid contract address: ${c.name}`);
  }
  assert.equal(Object.keys(BSC_TOKENS).length, 4);
});

test('Deposit flow has 0% Hinkal protocol fee and passes policy within limits', () => {
  const res = evaluatePolicy({
    action: 'deposit',
    tokenSymbol: 'USDT',
    amount: 500,
    gasPriceGwei: 1.0
  });
  assert.equal(res.status, 'PASS');
  assert.equal(res.cost.protocolFeeBps, 0);
  assert.equal(res.cost.protocolFeeUsd, 0);
  assert.equal(res.mcpPayload.params.name, 'deposit');
  assert.equal(res.mcpPayload.params.arguments.chainId, 56);
  assert.equal(res.mcpPayload.params.arguments.tokenAddress, BSC_TOKENS.USDT.address);
});

test('Withdraw above escalateThreshold triggers REVIEW (dual approval) without blocking', () => {
  const res = evaluatePolicy({
    action: 'withdraw',
    tokenSymbol: 'USDC',
    amount: 2100,
    toAddress: VALID_ADDR_1
  });
  assert.equal(res.status, 'REVIEW');
  assert.equal(res.code, 'DUAL_APPROVAL_REQUIRED');
  assert.equal(res.warnings.length, 1);
  assert.equal(res.mcpPayload.params.arguments.toAddress, VALID_ADDR_1);
});

test('Order exceeding per-tx cap or daily cap is BLOCKED', () => {
  const overTx = evaluatePolicy({
    action: 'deposit',
    tokenSymbol: 'USDT',
    amount: 3200
  });
  assert.equal(overTx.status, 'BLOCKED');
  assert.ok(overTx.reasons.some(r => r.includes('per-tx cap')));

  const overDaily = evaluatePolicy(
    { action: 'deposit', tokenSymbol: 'USDT', amount: 1200 },
    { ...DEFAULT_POLICY, spentTodayUsd: 9200 }
  );
  assert.equal(overDaily.status, 'BLOCKED');
  assert.ok(overDaily.reasons.some(r => r.includes('24h cap')));
});

test('Sanctioned / blocklisted destination address is BLOCKED on withdraw and private_send', () => {
  const withdrawBlocked = evaluatePolicy({
    action: 'withdraw',
    tokenSymbol: 'USDT',
    amount: 100,
    toAddress: BLOCKED_ADDR
  });
  assert.equal(withdrawBlocked.status, 'BLOCKED');
  assert.ok(withdrawBlocked.reasons.some(r => r.includes('blocklist')));

  const batchBlocked = evaluatePolicy({
    action: 'private_send',
    tokenSymbol: 'USDT',
    recipients: [
      { address: VALID_ADDR_1, amount: 200 },
      { address: BLOCKED_ADDR, amount: 50 }
    ]
  });
  assert.equal(batchBlocked.status, 'BLOCKED');
  assert.ok(batchBlocked.reasons.some(r => r.includes('blocklist')));
});

test('Batch private_send sums all recipient amounts and builds valid @hinkal/mcp payload', () => {
  const res = evaluatePolicy({
    action: 'private_send',
    tokenSymbol: 'USDT',
    recipients: [
      { address: VALID_ADDR_1, amount: 400 },
      { address: VALID_ADDR_2, amount: 350 }
    ]
  });
  assert.equal(res.status, 'PASS');
  assert.equal(res.cost.amount, 750);
  assert.equal(res.mcpPayload.params.arguments.recipients.length, 2);
});

test('Private swap rejects identical tokens and excessive slippage', () => {
  const same = evaluatePolicy({
    action: 'private_swap',
    tokenSymbol: 'USDT',
    toTokenSymbol: 'USDT',
    amount: 100,
    slippagePercentage: 0.5
  });
  assert.equal(same.status, 'BLOCKED');

  const highSlip = evaluatePolicy({
    action: 'private_swap',
    tokenSymbol: 'USDT',
    toTokenSymbol: 'USDC',
    amount: 100,
    slippagePercentage: 4.0
  });
  assert.equal(highSlip.status, 'BLOCKED');
  assert.ok(highSlip.reasons.some(r => r.includes('Slippage')));

  const valid = evaluatePolicy({
    action: 'private_swap',
    tokenSymbol: 'WBNB',
    toTokenSymbol: 'USDT',
    amount: 1.5,
    slippagePercentage: 0.5
  });
  assert.equal(valid.status, 'PASS');
  assert.equal(valid.cost.usdValue, 960);
});

test('x402 private API payment enforces HTTPS and private temp wallet policy', () => {
  const httpFail = evaluatePolicy({
    action: 'complete_x402_request',
    tokenSymbol: 'USDC',
    amount: 2,
    url: 'http://insecure.example/paid',
    source: 'private'
  });
  assert.equal(httpFail.status, 'BLOCKED');

  const publicFail = evaluatePolicy({
    action: 'complete_x402_request',
    tokenSymbol: 'USDC',
    amount: 2,
    url: 'https://api.example.com/v1/quote',
    source: 'public'
  });
  assert.equal(publicFail.status, 'BLOCKED');

  const ok = evaluatePolicy({
    action: 'complete_x402_request',
    tokenSymbol: 'USDC',
    amount: 2.5,
    url: 'https://api.example.com/v1/quote',
    source: 'private'
  });
  assert.equal(ok.status, 'PASS');
  assert.equal(ok.mcpPayload.params.arguments.source, 'private');
});

test('Selective Disclosure Audit Receipt produces deterministic SHA-256 commitment and redacts counterparty', async () => {
  const req = {
    action: 'withdraw',
    tokenSymbol: 'USDT',
    amount: 320,
    toAddress: VALID_ADDR_1
  };
  const evaluation = evaluatePolicy(req);
  const ts = '2026-12-20T15:00:00.000Z';
  const r1 = await createAuditReceipt({ evaluation, request: req, auditorScope: 'redacted_compliance', timestamp: ts });
  const r2 = await createAuditReceipt({ evaluation, request: req, auditorScope: 'full_view_key', timestamp: ts });

  assert.equal(r1.commitmentHash, r2.commitmentHash);
  assert.match(r1.commitmentHash, /^0x[a-f0-9]{64}$/);
  assert.equal(r1.counterparty, redactAddress(VALID_ADDR_1));
  assert.equal(r2.counterparty, VALID_ADDR_1);

  const csv = receiptsToCsv([r1, r2]);
  assert.equal(csv.split('\n').length, 3);
  assert.ok(csv.includes(r1.receiptId));
});

test('Cost estimator returns accurate gas and protocol fee math', () => {
  const est = estimateCost({ action: 'private_transfer', tokenSymbol: 'USDT', amount: 1000, gasPriceGwei: 1.0 });
  assert.equal(est.protocolFeeBps, 15);
  assert.equal(est.protocolFeeUsd, 1.5);
  assert.ok(est.gasUsd > 0 && est.gasUsd < 1);
});
