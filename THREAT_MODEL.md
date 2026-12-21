# VeilLedger — Threat Model & Privacy Boundaries

## 1. Exposure Matrix

| Data Item | Direct `@hinkal/mcp` Agent Call | VeilLedger Policy Gate + `VeilLedgerPolicyAnchor.sol` |
|---|---|---|
| Prompt-injected overspend / drain | No pre-dispatch cap | **Blocked** deterministically (`perTxCap`, `daily24hCap`, `REVIEW` dual-approval) |
| Blocklisted / sanctioned recipient | Relies solely on relayer check | **Blocked** pre-dispatch + never anchored on-chain (`BlockedOrderCannotAnchor`) |
| `x402` private API payment funding | Could leak main EOA if misconfigured | **Enforces HTTPS + private temp wallet** before payload emission |
| Compliance audit receipt | Counterparty wallets exposed if logged raw | **SHA-256 selective-disclosure commitment** with `redacted_compliance` scope |

## 2. Attack Vectors & Mitigations

1. **Agent Prompt Injection / Unbounded Spend:**
   - *Mitigation:* `docs/engine.mjs` and `src/policy-cli.mjs` enforce hard per-tx USD caps, rolling 24h caps, token allowlists (`USDT`, `USDC`, `WBNB`, `FDUSD`), and swap slippage ceilings before any `@hinkal/mcp` JSON-RPC payload is emitted.
2. **Self-Approval of Escalated Treasury Orders:**
   - *Mitigation:* `VeilLedgerPolicyAnchor.approveEscalatedOrder` enforces `msg.sender != e.operator` (`SelfApprovalNotAllowed()`), requiring a distinct co-signer before `isClearedForExecution` returns `true` for `REVIEW` orders.
3. **Non-Custodial Key Isolation:**
   - *Mitigation:* The static web workbench never requests, stores, or transmits private keys or seed phrases.

## 3. Known Limitations & Mainnet Requirement Boundary

- **Hinkal Track Mainnet Requirement:** Hinkal's live shielded contracts (`Hinkal.sol` `0x7cb604...Cfa4`, `HinkalHelper.sol`, `HinkalWrapper.sol`, `HinkalWallet.sol`) are deployed on **BNB Smart Chain Mainnet (`chainId: 56`)**. Running a live shielded deposit/transfer/withdraw on BSC Mainnet requires real BNB gas + a small mainnet test deposit + Hinkal Access Token screening.
- **Current Build Scope:** Verified live against BSC Mainnet RPC (`eth_getCode` for all 4 Hinkal contracts) and live `@hinkal/mcp@0.0.8` stdio probe (36 tools + `ping`); `VeilLedgerPolicyAnchor.sol` compiles cleanly with `solc 0.8.24` (0 warnings) and includes read-only gas estimation for both BSC Testnet (97) and BSC Mainnet (56). No mainnet transaction has been executed without explicit operator funding approval.
