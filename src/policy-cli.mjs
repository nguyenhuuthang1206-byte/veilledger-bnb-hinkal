/**
 * VeilLedger CLI Policy Gate
 * Evaluates a proposed @hinkal/mcp action against deterministic BNB Chain treasury rules
 * and prints the decision, cost estimate, and JSON-RPC payload.
 *
 * Example:
 *   node src/policy-cli.mjs --action withdraw --token USDT --amount 450 --to 0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064
 */

import { evaluatePolicy, createAuditReceipt, DEFAULT_POLICY } from '../docs/engine.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith('--')) {
      out[key.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const action = args.action || 'deposit';
const request = {
  action,
  tokenSymbol: (args.token || 'USDT').toUpperCase(),
  amount: Number(args.amount || 500),
  toAddress: args.to || '0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064',
  recipient: args.recipient || 'hinkal_shielded_bsc_0x9a4f8b21c6e7d3a0',
  toTokenSymbol: (args.toToken || 'USDC').toUpperCase(),
  slippagePercentage: Number(args.slippage || 0.5),
  url: args.url || 'https://api.example.com/v1/market-feed',
  source: args.source || 'private',
  recipients:
    action === 'private_send'
      ? [
          { address: '0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064', amount: Number(args.amount || 300) },
          { address: '0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4', amount: 150 }
        ]
      : undefined
};

const evaluation = evaluatePolicy(request, DEFAULT_POLICY);
const receipt = await createAuditReceipt({
  evaluation,
  request,
  auditorScope: args.scope || 'redacted_compliance'
});

console.log(JSON.stringify({ evaluation, receipt }, null, 2));
process.exit(evaluation.status === 'BLOCKED' ? 2 : 0);
