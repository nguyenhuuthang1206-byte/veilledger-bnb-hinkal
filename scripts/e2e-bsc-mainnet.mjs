import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEPLOY_FILE = path.join(ROOT, 'deployments', 'bsc-mainnet.json');
const ARTIFACT_FILE = path.join(ROOT, 'artifacts', 'VeilLedgerPolicyAnchor.json');

const BSC_MAINNET_RPCS = [
  process.env.BSC_MAINNET_RPC,
  'https://bsc-rpc.publicnode.com',
  'https://bsc-dataseed.bnbchain.org',
].filter(Boolean);

async function connectRpc() {
  for (const url of BSC_MAINNET_RPCS) {
    try {
      const provider = new ethers.JsonRpcProvider(url, 56, { staticNetwork: true });
      const net = await provider.getNetwork();
      if (net.chainId === 56n) {
        await provider.getBlockNumber();
        return { provider, url };
      }
    } catch {}
  }
  throw new Error('No reachable BSC Mainnet RPC');
}

async function main() {
  if (process.env.CONFIRM_MAINNET !== 'YES') {
    throw new Error('Safety guard: set CONFIRM_MAINNET=YES after operator confirms BSC Mainnet E2E.');
  }
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error('Missing DEPLOYER_PRIVATE_KEY');
  if (!fs.existsSync(DEPLOY_FILE)) throw new Error('Run deploy:mainnet first');

  const deployment = JSON.parse(fs.readFileSync(DEPLOY_FILE, 'utf8'));
  const artifact = JSON.parse(fs.readFileSync(ARTIFACT_FILE, 'utf8'));
  const { provider } = await connectRpc();
  const wallet = new ethers.Wallet(pk, provider);
  const anchor = new ethers.Contract(deployment.address, artifact.abi, wallet);

  const policyHash = ethers.id('veilledger:policy:perTx=5000:daily=20000:escalate=2500');
  const passOrderId = ethers.id(`veilledger-pass-${Date.now()}`);
  const passCommitment = ethers.id('sha256:redacted_compliance:deposit:500USDT');
  const reviewOrderId = ethers.id(`veilledger-review-${Date.now()}`);
  const reviewCommitment = ethers.id('sha256:redacted_compliance:withdraw:3500USDT');

  // Negative check #1: BLOCKED order (decision = 0) must revert
  let rejectedBlockedOrder = false;
  try {
    await anchor.anchorAuditReceipt.staticCall(ethers.id('blocked-test'), policyHash, passCommitment, 0);
  } catch {
    rejectedBlockedOrder = true;
  }

  // Anchor real PASS order (decision = 1)
  const passTx = await anchor.anchorAuditReceipt(passOrderId, policyHash, passCommitment, 1);
  const passReceipt = await passTx.wait(1);
  const clearedPass = await anchor.isClearedForExecution(passOrderId, passCommitment);
  const rejectedTampered = !(await anchor.isClearedForExecution(passOrderId, ethers.id('tampered')));

  // Anchor REVIEW order (decision = 2) and test Negative check #2: self-approval must revert
  const reviewTx = await anchor.anchorAuditReceipt(reviewOrderId, policyHash, reviewCommitment, 2);
  const reviewReceipt = await reviewTx.wait(1);
  const reviewClearedBeforeCosign = await anchor.isClearedForExecution(reviewOrderId, reviewCommitment);

  let rejectedSelfApproval = false;
  try {
    await anchor.approveEscalatedOrder.staticCall(reviewOrderId);
  } catch {
    rejectedSelfApproval = true;
  }

  console.log(JSON.stringify({
    anchor: deployment.address,
    passOrderId,
    passTx: `https://bscscan.com/tx/${passTx.hash}`,
    passBlock: passReceipt.blockNumber,
    reviewOrderId,
    reviewTx: `https://bscscan.com/tx/${reviewTx.hash}`,
    reviewBlock: reviewReceipt.blockNumber,
    checks: {
      rejectedBlockedOrder,
      clearedPass,
      rejectedTampered,
      reviewHeldPendingCosign: !reviewClearedBeforeCosign,
      rejectedSelfApproval,
    },
    remainingDeployerBnb: ethers.formatEther(await provider.getBalance(wallet.address)),
  }, null, 2));
}

main().catch((err) => {
  console.error('E2E error:', err.message);
  process.exit(1);
});
