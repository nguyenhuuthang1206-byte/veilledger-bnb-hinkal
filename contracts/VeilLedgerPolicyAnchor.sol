// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title VeilLedgerPolicyAnchor
 * @notice Anchors deterministic SHA-256 selective-disclosure audit receipts for policy-gated
 *         Hinkal Protocol operations on BNB Smart Chain.
 *         Enforces that BLOCKED orders can never be anchored and supports explicit co-signer
 *         approval for REVIEW-escalated treasury orders without exposing counterparty wallets.
 */
contract VeilLedgerPolicyAnchor {
    enum PolicyDecision {
        BLOCKED,
        PASS,
        REVIEW
    }

    struct AuditEntry {
        address operator;
        address cosigner;
        bytes32 policyHash;
        bytes32 receiptCommitment;
        PolicyDecision decision;
        uint64 anchoredAt;
        uint64 approvedAt;
    }

    mapping(bytes32 => AuditEntry) public entries;
    mapping(address => uint256) public operatorEntryCount;

    event AuditAnchored(
        bytes32 indexed orderId,
        address indexed operator,
        bytes32 policyHash,
        bytes32 receiptCommitment,
        PolicyDecision decision,
        uint64 anchoredAt
    );

    event EscalationApproved(
        bytes32 indexed orderId,
        address indexed cosigner,
        uint64 approvedAt
    );

    error InvalidOrderId();
    error InvalidPolicyHash();
    error InvalidReceiptCommitment();
    error BlockedOrderCannotAnchor();
    error OrderAlreadyAnchored(bytes32 orderId);
    error OrderNotFound(bytes32 orderId);
    error NotEscalatedOrder(bytes32 orderId);
    error SelfApprovalNotAllowed();
    error AlreadyApproved(bytes32 orderId);

    function anchorAuditReceipt(
        bytes32 orderId,
        bytes32 policyHash,
        bytes32 receiptCommitment,
        PolicyDecision decision
    ) external {
        if (orderId == bytes32(0)) revert InvalidOrderId();
        if (policyHash == bytes32(0)) revert InvalidPolicyHash();
        if (receiptCommitment == bytes32(0)) revert InvalidReceiptCommitment();
        if (decision == PolicyDecision.BLOCKED) revert BlockedOrderCannotAnchor();
        if (entries[orderId].anchoredAt != 0) revert OrderAlreadyAnchored(orderId);

        uint64 ts = uint64(block.timestamp);
        entries[orderId] = AuditEntry({
            operator: msg.sender,
            cosigner: address(0),
            policyHash: policyHash,
            receiptCommitment: receiptCommitment,
            decision: decision,
            anchoredAt: ts,
            approvedAt: 0
        });

        unchecked {
            operatorEntryCount[msg.sender] += 1;
        }

        emit AuditAnchored(orderId, msg.sender, policyHash, receiptCommitment, decision, ts);
    }

    function approveEscalatedOrder(bytes32 orderId) external {
        AuditEntry storage e = entries[orderId];
        if (e.anchoredAt == 0) revert OrderNotFound(orderId);
        if (e.decision != PolicyDecision.REVIEW) revert NotEscalatedOrder(orderId);
        if (e.approvedAt != 0) revert AlreadyApproved(orderId);
        if (msg.sender == e.operator) revert SelfApprovalNotAllowed();

        uint64 ts = uint64(block.timestamp);
        e.cosigner = msg.sender;
        e.approvedAt = ts;

        emit EscalationApproved(orderId, msg.sender, ts);
    }

    function isClearedForExecution(bytes32 orderId, bytes32 expectedCommitment) external view returns (bool) {
        AuditEntry storage e = entries[orderId];
        if (e.anchoredAt == 0 || e.receiptCommitment != expectedCommitment) return false;
        if (e.decision == PolicyDecision.PASS) return true;
        if (e.decision == PolicyDecision.REVIEW) return e.approvedAt != 0;
        return false;
    }
}
