import { ethers } from 'ethers';
import { compileAnchor } from './compile-anchor.mjs';

async function estimateOnChain(rpcs, chainId, label, bytecode) {
  for (const url of rpcs) {
    try {
      const p = new ethers.JsonRpcProvider(url, chainId, { staticNetwork: true });
      const net = await p.getNetwork();
      if (net.chainId !== BigInt(chainId)) continue;
      const feeData = await p.getFeeData();
      const gasPrice = feeData.gasPrice || ethers.parseUnits('1', 'gwei');
      const deployGas = await p.estimateGas({ data: bytecode });
      const e2eGas = 210_000n; // anchorAuditReceipt (~140k) + approveEscalatedOrder (~70k)
      const totalWithMargin = ((deployGas + e2eGas) * 130n) / 100n;
      const costWei = totalWithMargin * gasPrice;
      return {
        label,
        chainId,
        rpc: url,
        gasPriceGwei: ethers.formatUnits(gasPrice, 'gwei'),
        deployGas: deployGas.toString(),
        e2eGas: e2eGas.toString(),
        totalGasWith30PctMargin: totalWithMargin.toString(),
        estimatedGasCostBnb: ethers.formatEther(costWei),
      };
    } catch {}
  }
  return { label, chainId, error: 'RPC unreachable' };
}

async function main() {
  const { artifact } = compileAnchor({ writeArtifact: true });
  const testnet = await estimateOnChain(
    ['https://bsc-testnet-rpc.publicnode.com', 'https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
    97,
    'BSC Testnet (chainId 97)',
    artifact.bytecode,
  );
  const mainnet = await estimateOnChain(
    ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org'],
    56,
    'BSC Mainnet (chainId 56 - READ ONLY)',
    artifact.bytecode,
  );
  console.log(JSON.stringify({
    project: 'BNB-HINKAL',
    contractsCount: 1,
    contractName: 'VeilLedgerPolicyAnchor',
    bytecodeBytes: (artifact.bytecode.length - 2) / 2,
    testnet,
    mainnetReadOnlyEstimate: mainnet,
    recommendedTestnetTbnb: '0.0150',
    hinkalMainnetE2ENote: 'Track requires live Hinkal flow on BSC Mainnet (chainId 56): est ~0.003-0.005 BNB (~$1.80-$3.00) for gas + tiny test deposit/withdraw; STOPPED pending operator decision.',
  }, null, 2));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
