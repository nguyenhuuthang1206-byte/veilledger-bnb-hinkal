import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';
import { compileAnchor } from './compile-anchor.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'deployments', 'bsc-mainnet.json');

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
      if (net.chainId === 56n && (await provider.getBlockNumber()) > 0) return { provider, url };
    } catch {}
  }
  throw new Error('No reachable BSC Mainnet RPC');
}

async function main() {
  if (process.env.CONFIRM_MAINNET !== 'YES') {
    throw new Error('Safety guard: set CONFIRM_MAINNET=YES after operator confirms BSC Mainnet funding.');
  }
  const pk = process.env.DEPLOYER_PRIVATE_KEY;
  if (!pk) throw new Error('Missing DEPLOYER_PRIVATE_KEY');

  const { artifact } = compileAnchor({ writeArtifact: true });
  const { provider, url } = await connectRpc();
  const wallet = new ethers.Wallet(pk, provider);
  const balance = await provider.getBalance(wallet.address);
  if (balance < ethers.parseEther('0.0005')) {
    throw new Error(`Insufficient BNB on ${wallet.address}: ${ethers.formatEther(balance)} BNB (need >= 0.0005 BNB)`);
  }

  const nonce = await provider.getTransactionCount(wallet.address, 'pending');
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const contract = await factory.deploy({ nonce });
  const deployTx = contract.deploymentTransaction();
  const receipt = await deployTx.wait(1);
  const address = await contract.getAddress();

  const record = {
    network: 'bsc-mainnet',
    chainId: 56,
    rpc: url,
    contractName: 'VeilLedgerPolicyAnchor',
    address,
    deployer: wallet.address,
    txHash: deployTx.hash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString(),
    bscscanAddress: `https://bscscan.com/address/${address}`,
    bscscanTx: `https://bscscan.com/tx/${deployTx.hash}`,
    deployedAt: new Date().toISOString(),
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log('Deployed VeilLedgerPolicyAnchor (BSC Mainnet #56):', JSON.stringify(record, null, 2));
}

main().catch((err) => {
  console.error('Deploy error:', err.message);
  process.exit(1);
});
