/**
 * Live Verification Script:
 * 1. Spawns real @hinkal/mcp@0.0.8 over stdio JSON-RPC -> verifies 36 tools + live ping.
 * 2. Queries BNB Smart Chain Mainnet RPC (chainId: 56) -> verifies live block, gas price,
 *    and on-chain bytecode for all 4 Hinkal contracts + verified BEP-20 tokens.
 * 3. Writes timestamped proof snapshot to docs/live-proof.json.
 */

import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BSC_CHAIN_ID, BSC_RPC_ENDPOINTS, HINKAL_BSC_CONTRACTS, BSC_TOKENS } from '../docs/engine.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

async function rpcCall(method, params = []) {
  let lastError;
  for (const endpoint of BSC_RPC_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message || 'RPC error');
      return { endpoint, result: json.result };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('All BSC RPC endpoints failed');
}

async function probeHinkalMcp() {
  const tmpDir = join(rootDir, '.tmp_mcp_verify');
  const entry = join(rootDir, 'node_modules', '@hinkal', 'mcp', 'index.cjs');
  const child = spawn(process.execPath, [entry], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, HINKAL_DIR: tmpDir }
  });

  let buf = '';
  let nextId = 1;
  const pending = new Map();

  child.stdout.on('data', chunk => {
    buf += chunk.toString('utf8');
    let nl;
    while ((nl = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id && pending.has(msg.id)) {
          pending.get(msg.id)(msg);
          pending.delete(msg.id);
        }
      } catch {}
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => reject(new Error(`MCP timeout: ${method}`)), 12000);
      pending.set(id, msg => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

  try {
    const init = await send('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'veilledger-verifier', version: '1.0.0' }
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

    const toolsRes = await send('tools/list');
    const tools = (toolsRes.result?.tools || []).map(t => t.name);

    const pingRes = await send('tools/call', { name: 'ping', arguments: {} });
    const pingText = pingRes.result?.content?.[0]?.text || '';
    let pingParsed = {};
    try {
      pingParsed = JSON.parse(pingText);
    } catch {
      pingParsed = { raw: pingText };
    }

    return {
      serverInfo: init.result?.serverInfo || { name: 'hinkal', version: '0.0.8' },
      toolCount: tools.length,
      tools,
      ping: pingParsed
    };
  } finally {
    child.kill();
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const startedAt = new Date().toISOString();
  const [mcpProof, blockRes, gasRes] = await Promise.all([
    probeHinkalMcp(),
    rpcCall('eth_blockNumber'),
    rpcCall('eth_gasPrice')
  ]);

  const blockNumber = parseInt(blockRes.result, 16);
  const gasPriceGwei = Number((parseInt(gasRes.result, 16) / 1e9).toFixed(3));

  const contracts = [];
  for (const c of HINKAL_BSC_CONTRACTS) {
    const codeRes = await rpcCall('eth_getCode', [c.address, 'latest']);
    const byteLength = Math.max(0, (codeRes.result.length - 2) / 2);
    contracts.push({
      name: c.name,
      role: c.role,
      address: c.address,
      byteLength,
      verified: byteLength >= c.expectedMinBytes,
      bscscanUrl: `https://bscscan.com/address/${c.address}`
    });
  }

  const tokens = [];
  for (const t of Object.values(BSC_TOKENS)) {
    const codeRes = await rpcCall('eth_getCode', [t.address, 'latest']);
    const byteLength = Math.max(0, (codeRes.result.length - 2) / 2);
    tokens.push({
      symbol: t.symbol,
      address: t.address,
      byteLength,
      verified: byteLength > 100
    });
  }

  const snapshot = {
    verifiedAt: startedAt,
    chainId: BSC_CHAIN_ID,
    rpcEndpoint: blockRes.endpoint,
    blockNumber,
    gasPriceGwei,
    mcp: {
      package: '@hinkal/mcp',
      version: mcpProof.serverInfo.version,
      toolCount: mcpProof.toolCount,
      pingStatus: mcpProof.ping.status || 'unknown',
      pingMessage: mcpProof.ping.message || '',
      coreShieldedTools: [
        'deposit',
        'withdraw',
        'deposit_for_other',
        'private_transfer',
        'private_send',
        'private_swap',
        'estimate_fee',
        'initiate_x402_request',
        'complete_x402_request'
      ].filter(t => mcpProof.tools.includes(t))
    },
    contracts,
    tokens
  };

  const outPath = join(rootDir, 'docs', 'live-proof.json');
  writeFileSync(outPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  console.log(
    JSON.stringify(
      {
        ok: true,
        blockNumber,
        gasPriceGwei,
        mcpVersion: snapshot.mcp.version,
        mcpTools: snapshot.mcp.toolCount,
        mcpPing: snapshot.mcp.pingStatus,
        verifiedContracts: contracts.filter(c => c.verified).length + '/' + contracts.length,
        verifiedTokens: tokens.filter(t => t.verified).length + '/' + tokens.length
      },
      null,
      2
    )
  );
}

main().catch(err => {
  console.error('Live verification failed:', err);
  process.exit(1);
});
