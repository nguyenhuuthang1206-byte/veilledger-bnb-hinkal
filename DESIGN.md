# DESIGN.md — VeilLedger (BNB Chain × Hinkal Protocol)

## 1. Visual Direction & Context
- **Context:** Standalone open-source Web3 treasury & AI agent workbench (`gu-hoacaido` Context B — warm neutral engineering desk).
- **Goal:** Instant judge clarity within 3 seconds. Asymmetric `65/35` primary workspace: interactive Hinkal shielded settlement composer on the left, live BNB Chain Mainnet on-chain contract verifier on the right.
- **Anti-AI-Slop Rules:** Zero neon/purple gradients, zero glassmorphism blur, zero generic 3-4 equal-card hero grids, zero emoji bullet lists, zero marketing fluff. Every number has a unit, source, and timestamp.

## 2. Locked Design Tokens
- **Surfaces (90–95% warm neutral):**
  - `--bg`: `#F3F0EA` (primary canvas)
  - `--surface`: `#ECE9E2` (elevated panel)
  - `--surface-card`: `#FAF8F4` (interactive composer / table row)
  - `--border`: `#D8D4CC` (1px hairline dividers, ≥ 3:1 contrast)
- **Typography:**
  - Display & UI: `'Be Vietnam Pro', 'Segoe UI', sans-serif` (weights 400, 600)
  - Data, hashes, addresses, JSON-RPC: `'JetBrains Mono', 'Cascadia Mono', monospace`
  - Scale: `12 · 14 · 16 · 20 · 25 · 31 · 39 px`
  - Primary text: `#1F1E1D` (contrast > 13:1 on `#F3F0EA`)
  - Secondary text: `#5C574F` (contrast > 5.8:1 on `#F3F0EA`)
- **Single Accent (< 3% viewport area):**
  - `--accent`: `#B5562F` (terracotta, white text `#FAF8F4`, contrast > 4.7:1)
  - `--accent-hover`: `#9A4624`
- **Semantic Status (always paired with explicit text label, never color alone):**
  - `PASS / VERIFIED`: `#2A7349`
  - `REVIEW / WARNING`: `#8F5E12`
  - `BLOCKED / ERROR`: `#C62828`
- **Spacing & Radius:**
  - Rhythm: `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 px`
  - Radius: `6 px` (inputs, buttons, badges), `10 px` (panels)
  - Interactive tap/click targets: `≥ 36 px` desktop, `≥ 44 px` mobile.

## 3. Layout & Information Hierarchy
1. **Top Bar (single compact row):** Custom geometric SVG logo (`VeilLedger`), network badge (`BNB Smart Chain #56`), live RPC block indicator, and quick jump to MCP setup.
2. **Hero Strip (compact, ≤ 20% height):** Short 5-word headline (`Policy-Gated Hinkal Settlement Desk`), 1-sentence technical scope, and 3 inline verified facts (4 BSC Mainnet contracts, 36 `@hinkal/mcp` tools, live RPC block).
3. **Primary Asymmetric Workspace (`65% / 35%` on desktop, single-column stack on `≤ 960px`):**
   - **Left (65%):** Shielded Action Composer (`deposit`, `private_transfer`, `private_send`, `withdraw`, `private_swap`, `complete_x402_request`) + Policy Guardrail controls + deterministic `PASS / REVIEW / BLOCKED` decision box + live `@hinkal/mcp` JSON-RPC payload & Selective Disclosure receipt button.
   - **Right (35%):** Live BNB Chain RPC Verifier (`bsc-dataseed.binance.org` + fallback) showing real-time block number, gas price (Gwei), and live `eth_getCode` bytecode verification for `Hinkal.sol`, `HinkalHelper.sol`, `HinkalWrapper.sol`, and `HinkalWallet.sol` with BscScan links.
4. **Architecture Strip (left-to-right 4-stage pipeline):** `Agent / Operator` → `VeilLedger Policy Gate` → `@hinkal/mcp v0.0.8` → `Hinkal.sol (BSC #56)`.
5. **Selective Disclosure Audit Ledger:** Right-aligned numeric columns, redacted counterparty preview, SHA-256 commitment hash, JSON/CSV download.

## 4. P0 → P3 Audit Checklist
- **P0 (Blocker):** Zero console/runtime errors; no horizontal overflow at `1440×900` or `390×844`; all buttons clickable; text contrast ≥ 4.5:1.
- **P1 (Major):** Strict adherence to warm-neutral tokens (no purple/neon); explicit text labels on all status pills; accessible focus outlines and ≥ 36px/44px hit targets.
- **P2 (Polish):** Aligned 12-column grid; max 2 nested border layers; spacing strictly on `4/8/12/16/24/32/48` rhythm.
- **P3 (Detail):** Right-aligned tabular numerals (`font-variant-numeric: tabular-nums`), consistent decimal places, crisp 1px rules.
