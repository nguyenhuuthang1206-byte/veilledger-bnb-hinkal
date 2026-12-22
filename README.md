# VeilLedger

Policy-gated confidential treasury and AI agent settlement desk for BNB Smart Chain (`chainId: 56`), built on **Hinkal Protocol** and **`@hinkal/mcp@0.0.8`**.

- **Live App:** https://nguyenhuuthang1206-byte.github.io/veilledger-bnb-hinkal/
- **Live Verification Snapshot:** [`docs/live-proof.json`](./docs/live-proof.json)
- **Track:** BNB Chain Privacy Hackathon — Hinkal Track ($2,500)

## Why VeilLedger Exists

Hinkal's `@hinkal/mcp` server lets AI agents execute private deposits, shielded transfers, batch payouts (`private_send`), in-pool swaps, and `x402` private API payments through standard MCP JSON-RPC calls.

In a DAO treasury or autonomous agent setup, calling shielded payout tools directly without pre-dispatch limits creates operational risk: a misconfigured prompt can exceed spend caps, pick a non-private `x402` funding source, or route funds to a blocklisted address. On the compliance side, teams still need deterministic audit records without publishing counterparty wallets on-chain.

VeilLedger sits directly in front of `@hinkal/mcp`:
1. **Deterministic Policy Gate (`docs/engine.mjs`, `src/policy-cli.mjs`)** checks per-transaction USD cap, rolling 24h daily cap, dual-approval escalation threshold, BEP-20 token allowlist (`USDT`, `USDC`, `WBNB`, `FDUSD`), batch recipient sum, swap slippage ceiling, `x402` HTTPS + private temp-wallet enforcement, and compliance blocklist screening.
2. **Exact `@hinkal/mcp@0.0.8` Payload Generation** outputs validated JSON-RPC `tools/call` requests for `deposit`, `private_transfer`, `private_send`, `withdraw`, `private_swap`, and `complete_x402_request`.
3. **Live BNB Chain Mainnet Contract Verifier (`src/mcp-probe.mjs` + Browser RPC)** calls `bsc-dataseed.binance.org` (`eth_blockNumber`, `eth_gasPrice`, `eth_getCode`) and probes `@hinkal/mcp@0.0.8` over stdio JSON-RPC (`tools/list` = 36 tools, `ping` = `{"status":"success","message":"hinkal api is on"}`).
4. **Selective Disclosure Audit Ledger** computes deterministic SHA-256 commitment hashes for every evaluated order and exports CSV/JSON audit packs in either `redacted_compliance` or `full_view_key` scope.

## Verified Hinkal Contracts on BNB Smart Chain (#56)

Verified live via `eth_getCode` on BNB Smart Chain Mainnet (block `#140,468,632`):

| Contract | Role | Address | Bytecode |
| --- | --- | --- | ---: |
| `Hinkal.sol` | Core Shielded Pool & Groth16 Verifier | `0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4` | 22,454 B |
| `HinkalHelper.sol` | Relayer & Access Screening Helper | `0x22EC8949E47795E01A8e42D60f7681075071fD95` | 14,428 B |
| `HinkalWrapper.sol` | Shielded DeFi Action Wrapper | `0x0fAb8C78cC588D2dc2B96971685747FC980c08fb` | 5,611 B |
| `HinkalWallet.sol` | Shielded Smart Wallet Entry | `0xb34e79F356aBd059DF1B1ef0A136Db65f6659e49` | 3,589 B |
| `VeilLedgerPolicyAnchor.sol` | **VeilLedger Mainnet Policy & Audit Anchor (Verified)** | [`0x406E5Dc2D39261e040B443D8677C90c99fDB991C`](https://bscscan.com/address/0x406E5Dc2D39261e040B443D8677C90c99fDB991C) ([Sourcify `exact_match`](https://repo.sourcify.dev/56/0x406E5Dc2D39261e040B443D8677C90c99fDB991C)) | 1,954 B |

## Architecture

```
Agent / Treasury Operator
        |
        v
VeilLedger Policy Gate (docs/engine.mjs + src/policy-cli.mjs)
  - Per-tx & 24h USD caps, dual-approval threshold
  - BEP-20 allowlist, slippage cap, blocklist screening
  - SHA-256 selective disclosure receipt generator
        |
        v
@hinkal/mcp v0.0.8 (stdio JSON-RPC, 36 tools)
        |
        v
Hinkal.sol on BNB Smart Chain Mainnet (chainId: 56)
```

## Quick Start & Verification

Requires Node.js 18+.

```bash
npm install
npm test
npm run verify:live
npm run policy:check -- --action deposit --token USDT --amount 500
```

- `npm test`: runs the 10-case automated test suite (`node --test tests/engine.test.mjs`) covering all 6 shielded flows, policy blocks/escalations, fee math, and SHA-256 receipt integrity.
- `npm run verify:live`: spawns `@hinkal/mcp@0.0.8` over stdio, checks all 36 tools + `ping`, queries BSC Mainnet RPC for live block, gas price, and bytecode of all 4 Hinkal contracts, and refreshes `docs/live-proof.json`.
- `npm run policy:check`: evaluates a proposed transaction from the command line and exits with code `0` (`PASS`/`REVIEW`) or `2` (`BLOCKED`).

## Threat Model & Real vs. Simulated Scope

See [THREAT_MODEL.md](./THREAT_MODEL.md) for prompt-injection spend-cap defenses, dual-approval enforcement, and mainnet boundaries.

| Component | Status | Verification |
| --- | --- | --- |
| Live BSC Mainnet (`chainId 56`) verification of 4 Hinkal contracts (`Hinkal.sol` + Helper/Wrapper/Wallet) | **Live RPC** | `docs/live-proof.json` & `npm run verify:live` |
| `@hinkal/mcp@0.0.8` stdio JSON-RPC probe (36 tools + `ping`) | **Live SDK** | `src/mcp-probe.mjs` |
| Policy Gate (`docs/engine.mjs`, `src/policy-cli.mjs`) & SHA-256 selective-disclosure receipts | **Real** | `tests/engine.test.mjs` |
| `contracts/VeilLedgerPolicyAnchor.sol` (blocks `BLOCKED` orders, enforces non-self co-signer on `REVIEW`) | **Live & Verified on BSC Mainnet (`chainId 56`)** (`solc 0.8.24`, `exact_match` on Sourcify) | [`0x406E5Dc2...991C`](https://bscscan.com/address/0x406E5Dc2D39261e040B443D8677C90c99fDB991C) ([Deploy Tx](https://bscscan.com/tx/0x3658a638e458a81f254794f63c1ac9f2bddbde01b9aa2f988630a2e4826000c9), Block `#140,854,652`, [`deployments/bsc-mainnet.json`](deployments/bsc-mainnet.json)) |
| BSC Mainnet (`chainId 56`) E2E flow (`PASS` + `REVIEW` anchoring, 3 negative checks: `BLOCKED`, tampered commitment, self-approval) | **Live On-Chain** | [PASS Tx](https://bscscan.com/tx/0x62988a614fc964c92af4afc37c2b3836bb399ad322c74b566007534e853c3745) (Block `#140,854,659`), [REVIEW Tx](https://bscscan.com/tx/0x9ca83025a4499170eb7540883ce2a264442521db2b1118e60710726f5dea088e) (Block `#140,854,664`) |
| Live Hinkal shielded pool tx (`deposit` / `private_transfer` / `withdraw`) | **Operator enclave boundary** | Requires Hinkal Access Token screening + funded enclave wallet via `@hinkal/mcp` |

- **Non-custodial browser workbench:** The static GitHub Pages frontend never touches private keys or seed phrases; it validates policy, verifies BSC contracts live via RPC, and emits exact `@hinkal/mcp` payloads for local agent execution.
- **Local clock sensitivity on enclave attestation:** During live stdio testing of `@hinkal/mcp@0.0.8`, `ping` succeeds immediately while enclave JWT attestation checks strict system clock alignment (`nbf`/`exp`). Operators running `@hinkal/mcp` locally should keep NTP sync enabled.
- **Gas & fee estimates:** Gas price is fetched live from BSC RPC (`eth_gasPrice`), while Hinkal protocol fee bps (`0` bps on deposit, `15–30` bps on shielded transfers/swaps/payouts) are modeled locally until `estimate_fee` is invoked against a funded enclave wallet.

## License

MIT
