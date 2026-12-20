import {
  BSC_RPC_ENDPOINTS,
  HINKAL_BSC_CONTRACTS,
  DEFAULT_POLICY,
  evaluatePolicy,
  createAuditReceipt,
  receiptsToCsv,
  redactAddress
} from './engine.mjs';

const state = {
  action: 'deposit',
  gasPriceGwei: 0.05,
  receipts: []
};

const els = {
  tabs: document.querySelectorAll('.tab-btn'),
  presets: document.querySelectorAll('[data-preset]'),
  token: document.getElementById('input-token'),
  amount: document.getElementById('input-amount'),
  fieldAmount: document.getElementById('field-amount'),
  labelAmount: document.getElementById('label-amount'),
  rowToAddress: document.getElementById('row-to-address'),
  toAddress: document.getElementById('input-to-address'),
  rowRecipient: document.getElementById('row-recipient'),
  recipient: document.getElementById('input-recipient'),
  rowBatch: document.getElementById('row-batch'),
  batch: document.getElementById('input-batch'),
  rowSwap: document.getElementById('row-swap'),
  toToken: document.getElementById('input-to-token'),
  slippage: document.getElementById('input-slippage'),
  rowX402: document.getElementById('row-x402'),
  x402Url: document.getElementById('input-x402-url'),
  x402Source: document.getElementById('input-x402-source'),
  policyPerTx: document.getElementById('policy-per-tx'),
  policyDaily: document.getElementById('policy-daily'),
  policyEscalate: document.getElementById('policy-escalate'),
  summaryCap: document.getElementById('summary-cap'),
  summaryDaily: document.getElementById('summary-daily'),
  verdictBox: document.getElementById('verdict-box'),
  verdictBadge: document.getElementById('verdict-badge'),
  verdictTitle: document.getElementById('verdict-title'),
  verdictFlow: document.getElementById('verdict-flow'),
  verdictReasons: document.getElementById('verdict-reasons'),
  costUsd: document.getElementById('cost-usd'),
  costFee: document.getElementById('cost-fee'),
  costGas: document.getElementById('cost-gas'),
  costTotal: document.getElementById('cost-total'),
  payloadOut: document.getElementById('mcp-payload-out'),
  scopeSelect: document.getElementById('input-scope'),
  btnCopyPayload: document.getElementById('btn-copy-payload'),
  btnLogReceipt: document.getElementById('btn-log-receipt'),
  btnRefreshRpc: document.getElementById('btn-refresh-rpc'),
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnExportJson: document.getElementById('btn-export-json'),
  btnCopyConfig: document.getElementById('btn-copy-config'),
  navBlockPill: document.getElementById('nav-block-pill'),
  metricContracts: document.getElementById('metric-contracts'),
  metricTools: document.getElementById('metric-tools'),
  metricGas: document.getElementById('metric-gas'),
  rpcEndpoint: document.getElementById('rpc-endpoint'),
  rpcBlock: document.getElementById('rpc-block'),
  rpcTimestamp: document.getElementById('rpc-timestamp'),
  mcpProbeStatus: document.getElementById('mcp-probe-status'),
  contractList: document.getElementById('contract-list'),
  ledgerTbody: document.getElementById('ledger-tbody')
};

function parseBatchText(text) {
  return text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .map(line => {
      const [address, amount] = line.split(',').map(s => s.trim());
      return { address: address || '', amount: Number(amount) };
    });
}

function currentPolicy() {
  const maxPerTxUsd = Number(els.policyPerTx.value) || DEFAULT_POLICY.maxPerTxUsd;
  const dailyLimitUsd = Number(els.policyDaily.value) || DEFAULT_POLICY.dailyLimitUsd;
  const escalateThresholdUsd = Number(els.policyEscalate.value) || DEFAULT_POLICY.escalateThresholdUsd;
  els.summaryCap.textContent = `$${maxPerTxUsd.toLocaleString('en-US')}`;
  els.summaryDaily.textContent = `$${dailyLimitUsd.toLocaleString('en-US')}`;
  return {
    ...DEFAULT_POLICY,
    maxPerTxUsd,
    dailyLimitUsd,
    escalateThresholdUsd
  };
}

function currentRequest() {
  return {
    action: state.action,
    tokenSymbol: els.token.value,
    amount: Number(els.amount.value),
    toAddress: els.toAddress.value.trim(),
    recipient: els.recipient.value.trim(),
    recipients: state.action === 'private_send' ? parseBatchText(els.batch.value) : undefined,
    toTokenSymbol: els.toToken.value,
    slippagePercentage: Number(els.slippage.value),
    url: els.x402Url.value.trim(),
    source: els.x402Source.value,
    gasPriceGwei: state.gasPriceGwei
  };
}

function syncFieldVisibility() {
  const a = state.action;
  els.fieldAmount.hidden = a === 'private_send';
  els.labelAmount.textContent = a === 'complete_x402_request' ? 'Approved Max Amount' : 'Amount';
  els.rowToAddress.hidden = a !== 'withdraw';
  els.rowRecipient.hidden = a !== 'private_transfer';
  els.rowBatch.hidden = a !== 'private_send';
  els.rowSwap.hidden = a !== 'private_swap';
  els.rowX402.hidden = a !== 'complete_x402_request';
}

function renderEvaluation() {
  const req = currentRequest();
  const pol = currentPolicy();
  const ev = evaluatePolicy(req, pol);

  els.verdictBox.dataset.status = ev.status;
  els.verdictBadge.textContent = ev.status;
  els.verdictTitle.textContent =
    ev.status === 'PASS'
      ? 'Policy Approved — Ready for @hinkal/mcp Dispatch'
      : ev.status === 'REVIEW'
        ? 'Dual-Approval Review Required Before Dispatch'
        : 'Blocked by Treasury Policy Guardrail';

  els.verdictFlow.textContent = ev.cost ? ev.cost.flow : '';

  const messages = [...ev.reasons, ...ev.warnings];
  els.verdictReasons.innerHTML = messages.map(m => `<li>${escapeHtml(m)}</li>`).join('');

  if (ev.cost) {
    els.costUsd.textContent = `$${ev.cost.usdValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    els.costFee.textContent = `$${ev.cost.protocolFeeUsd.toFixed(4)} (${ev.cost.protocolFeeBps} bps)`;
    els.costGas.textContent = `$${ev.cost.gasUsd.toFixed(4)}`;
    els.costTotal.textContent = `$${ev.cost.totalCostUsd.toFixed(4)}`;
  }

  els.payloadOut.textContent = JSON.stringify(ev.mcpPayload, null, 2);
  return { req, ev };
}

function renderLedger() {
  if (state.receipts.length === 0) {
    els.ledgerTbody.innerHTML = '<tr><td colspan="7" class="mono-sm">No receipts recorded yet.</td></tr>';
    return;
  }
  els.ledgerTbody.innerHTML = state.receipts
    .map(r => {
      const pillClass = r.status === 'PASS' ? 'pill-pass' : r.status === 'REVIEW' ? 'pill-review' : 'pill-blocked';
      return `<tr>
        <td class="num"><strong>${escapeHtml(r.receiptId)}</strong></td>
        <td><code>${escapeHtml(r.action)}</code></td>
        <td><span class="pill ${pillClass}">${escapeHtml(r.status)}</span></td>
        <td>${escapeHtml(r.counterparty)} <span class="mono-sm">(${r.auditorScope === 'full_view_key' ? 'view-key' : 'redacted'})</span></td>
        <td class="num">${Number(r.amount).toLocaleString('en-US')} ${escapeHtml(r.token)}</td>
        <td class="num">$${Number(r.usdValue).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        <td class="num" title="${escapeHtml(r.commitmentHash)}">${escapeHtml(r.commitmentHash.slice(0, 14))}...${escapeHtml(r.commitmentHash.slice(-6))}</td>
      </tr>`;
    })
    .join('');
}

async function rpcCall(method, params = []) {
  for (const url of BSC_RPC_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json.result) return { url, result: json.result };
    } catch {}
  }
  return null;
}

function renderContracts(contracts) {
  els.contractList.innerHTML = contracts
    .map(c => {
      const ok = c.verified;
      return `<div class="contract-item">
        <div class="contract-top">
          <span class="contract-name">${escapeHtml(c.name)}</span>
          <span class="status-inline ${ok ? 'status-pass' : 'status-blocked'}">${ok ? 'VERIFIED' : 'MISSING'} · ${Number(c.byteLength).toLocaleString('en-US')} B</span>
        </div>
        <div class="contract-role">${escapeHtml(c.role)}</div>
        <div class="contract-addr">
          <span>${escapeHtml(redactAddress(c.address))}</span>
          <a href="https://bscscan.com/address/${escapeHtml(c.address)}" target="_blank" rel="noopener">BscScan -&gt;</a>
        </div>
      </div>`;
    })
    .join('');
}

async function loadLiveProof() {
  els.btnRefreshRpc.disabled = true;
  els.btnRefreshRpc.textContent = 'Checking...';

  let snapshot = null;
  try {
    const snapRes = await fetch('./live-proof.json');
    if (snapRes.ok) snapshot = await snapRes.json();
  } catch {}

  if (snapshot) {
    els.metricTools.textContent = String(snapshot.mcp?.toolCount || 36);
    els.mcpProbeStatus.textContent = `v${snapshot.mcp?.version || '0.0.8'} · ${snapshot.mcp?.toolCount || 36} tools · ${String(snapshot.mcp?.pingStatus || 'success').toUpperCase()}`;
    renderContracts(snapshot.contracts || []);
  }

  const [blockRes, gasRes] = await Promise.all([rpcCall('eth_blockNumber'), rpcCall('eth_gasPrice')]);
  if (blockRes && gasRes) {
    const blockNum = parseInt(blockRes.result, 16);
    const gasGwei = Number((parseInt(gasRes.result, 16) / 1e9).toFixed(3));
    state.gasPriceGwei = gasGwei > 0 ? gasGwei : 0.05;

    const host = new URL(blockRes.url).hostname;
    els.rpcEndpoint.textContent = host;
    els.rpcBlock.textContent = `#${blockNum.toLocaleString('en-US')}`;
    els.navBlockPill.textContent = `BSC #${blockNum.toLocaleString('en-US')}`;
    els.metricGas.textContent = `${gasGwei.toFixed(2)}`;
    els.rpcTimestamp.textContent = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

    const liveContracts = await Promise.all(
      HINKAL_BSC_CONTRACTS.map(async c => {
        const code = await rpcCall('eth_getCode', [c.address, 'latest']);
        const byteLength = code ? Math.max(0, (code.result.length - 2) / 2) : 0;
        return { ...c, byteLength, verified: byteLength >= c.expectedMinBytes };
      })
    );
    const okCount = liveContracts.filter(c => c.verified).length;
    els.metricContracts.textContent = `${okCount}/${liveContracts.length}`;
    renderContracts(liveContracts);
    renderEvaluation();
  } else if (snapshot) {
    els.rpcBlock.textContent = `#${snapshot.blockNumber.toLocaleString('en-US')} (snapshot)`;
    els.navBlockPill.textContent = `BSC #${snapshot.blockNumber.toLocaleString('en-US')}`;
    els.metricGas.textContent = `${Number(snapshot.gasPriceGwei).toFixed(2)}`;
    els.rpcTimestamp.textContent = snapshot.verifiedAt.replace('T', ' ').slice(0, 19) + ' UTC';
  }

  els.btnRefreshRpc.disabled = false;
  els.btnRefreshRpc.textContent = 'Re-verify';
}

async function seedInitialReceipts() {
  const samples = [
    {
      action: 'deposit',
      tokenSymbol: 'USDT',
      amount: 1200,
      gasPriceGwei: 0.05
    },
    {
      action: 'private_send',
      tokenSymbol: 'USDC',
      recipients: [
        { address: '0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064', amount: 420 },
        { address: '0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4', amount: 380 }
      ],
      gasPriceGwei: 0.05
    },
    {
      action: 'complete_x402_request',
      tokenSymbol: 'USDC',
      amount: 0.25,
      url: 'https://api.example.com/v1/bsc-orderflow',
      source: 'private',
      gasPriceGwei: 0.05
    }
  ];

  for (const req of samples) {
    const ev = evaluatePolicy(req, DEFAULT_POLICY);
    const rec = await createAuditReceipt({
      evaluation: ev,
      request: req,
      auditorScope: 'redacted_compliance',
      timestamp: '2026-12-20T14:55:00.000Z'
    });
    state.receipts.push(rec);
  }
  renderLedger();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadText(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Event bindings
els.tabs.forEach(btn => {
  btn.addEventListener('click', () => {
    els.tabs.forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    state.action = btn.dataset.action;
    syncFieldVisibility();
    renderEvaluation();
  });
});

els.presets.forEach(btn => {
  btn.addEventListener('click', () => {
    const p = btn.dataset.preset;
    if (p === 'payroll') {
      state.action = 'private_send';
      els.token.value = 'USDT';
      els.batch.value =
        '0xF09230db86A38e6fA8bB47e4736E6370Cfd0e064, 420\n0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4, 380';
    } else if (p === 'x402') {
      state.action = 'complete_x402_request';
      els.token.value = 'USDC';
      els.amount.value = '0.50';
      els.x402Url.value = 'https://api.example.com/v1/bsc-orderflow';
      els.x402Source.value = 'private';
    } else if (p === 'blocked') {
      state.action = 'withdraw';
      els.token.value = 'USDT';
      els.amount.value = '600';
      els.toAddress.value = '0x000000000000000000000000000000000000dead';
    }
    els.tabs.forEach(b => {
      const isMatch = b.dataset.action === state.action;
      b.classList.toggle('active', isMatch);
      b.setAttribute('aria-selected', String(isMatch));
    });
    syncFieldVisibility();
    renderEvaluation();
  });
});

document.getElementById('composer-form').addEventListener('input', () => renderEvaluation());

els.btnLogReceipt.addEventListener('click', async () => {
  const { req, ev } = renderEvaluation();
  const receipt = await createAuditReceipt({
    evaluation: ev,
    request: req,
    auditorScope: els.scopeSelect.value
  });
  state.receipts.unshift(receipt);
  renderLedger();
});

els.btnCopyPayload.addEventListener('click', async () => {
  await navigator.clipboard?.writeText(els.payloadOut.textContent);
  els.btnCopyPayload.textContent = 'Copied';
  setTimeout(() => (els.btnCopyPayload.textContent = 'Copy JSON-RPC'), 1200);
});

els.btnCopyConfig.addEventListener('click', async () => {
  const text = document.getElementById('mcp-config-snippet').textContent;
  await navigator.clipboard?.writeText(text);
  els.btnCopyConfig.textContent = 'Copied';
  setTimeout(() => (els.btnCopyConfig.textContent = 'Copy MCP Config'), 1200);
});

els.btnExportCsv.addEventListener('click', () => {
  downloadText('veilledger-audit-receipts.csv', receiptsToCsv(state.receipts), 'text/csv;charset=utf-8');
});

els.btnExportJson.addEventListener('click', () => {
  downloadText('veilledger-audit-receipts.json', JSON.stringify(state.receipts, null, 2), 'application/json');
});

els.btnRefreshRpc.addEventListener('click', () => loadLiveProof());

// Boot
syncFieldVisibility();
renderEvaluation();
seedInitialReceipts();
loadLiveProof();
