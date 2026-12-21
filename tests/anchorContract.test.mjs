import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';
import { compileAnchor } from '../scripts/compile-anchor.mjs';

test('VeilLedgerPolicyAnchor.sol compiles cleanly with solc 0.8.24 (0 errors, 0 warnings)', () => {
  const { artifact, warnings } = compileAnchor({ writeArtifact: false });
  assert.equal(warnings.length, 0, `Unexpected compiler warnings: ${warnings.map((w) => w.message).join('; ')}`);
  assert.ok(artifact.bytecode.startsWith('0x') && artifact.bytecode.length > 200);

  const iface = new ethers.Interface(artifact.abi);
  for (const fn of ['anchorAuditReceipt', 'approveEscalatedOrder', 'isClearedForExecution']) {
    assert.ok(iface.getFunction(fn), `Missing function ${fn}`);
  }
  for (const err of ['BlockedOrderCannotAnchor', 'SelfApprovalNotAllowed', 'NotEscalatedOrder', 'AlreadyApproved']) {
    assert.ok(iface.getError(err), `Missing custom error ${err}`);
  }
});

test('VeilLedgerPolicyAnchor ABI encodes audit anchoring and escalation approval cleanly', () => {
  const { artifact } = compileAnchor({ writeArtifact: false });
  const iface = new ethers.Interface(artifact.abi);
  const orderId = ethers.id('hinkal-order-01');
  const policyHash = ethers.id('policy-v1');
  const commitment = ethers.id('receipt-sha256-01');

  const d1 = iface.encodeFunctionData('anchorAuditReceipt', [orderId, policyHash, commitment, 2]);
  const d2 = iface.encodeFunctionData('approveEscalatedOrder', [orderId]);
  const d3 = iface.encodeFunctionData('isClearedForExecution', [orderId, commitment]);
  assert.ok(d1.startsWith('0x') && d2.startsWith('0x') && d3.startsWith('0x'));
});
