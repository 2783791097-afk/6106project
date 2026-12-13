// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IEscrow} from "./interfaces/IEscrow.sol";
import {IDisputeResolution} from "./interfaces/IDisputeResolution.sol";

contract DisputeResolution is IDisputeResolution, ReentrancyGuard {
    address public immutable escrow;
    mapping(uint256 => mapping(uint256 => Case)) private cases;
    mapping(uint256 => mapping(uint256 => mapping(bytes32 => bool))) private evidence;

    constructor(address escrowAddress) {
        if (escrowAddress.code.length == 0) revert InvalidEscrow();
        escrow = escrowAddress;
    }

    function openCase(uint256 orderId, uint256 i, address opener, bytes32 reasonHash) external nonReentrant {
        if (msg.sender != escrow) revert Unauthorized();
        Case storage c = cases[orderId][i];
        if (c.status != CaseStatus.None) revert CaseAlreadyExists();
        IEscrow.Order memory order = IEscrow(escrow).getOrder(orderId);
        c.employer = order.employer;
        c.freelancer = order.freelancer;
        c.primaryArbitrator = order.primaryArbitrator;
        c.backupArbitrator = order.backupArbitrator;
        c.opener = opener;
        c.reasonHash = reasonHash;
        c.amount = IEscrow(escrow).getMilestone(orderId, i).amount;
        c.arbitrationWindow = order.arbitrationWindow;
        c.switchAt = block.timestamp + order.arbitrationWindow;
        c.status = CaseStatus.Open;
        emit CaseOpened(orderId, i, c.amount, opener, reasonHash, c.switchAt);
    }

    function addEvidence(uint256 orderId, uint256 i, bytes32 digest) external nonReentrant {
        Case storage c = cases[orderId][i];
        if (c.status != CaseStatus.Open) revert CaseNotOpen();
        if (msg.sender != c.employer && msg.sender != c.freelancer) revert Unauthorized();
        if (digest == bytes32(0)) revert EmptyHash();
        if (evidence[orderId][i][digest]) revert DuplicateEvidence();
        evidence[orderId][i][digest] = true;
        emit EvidenceAdded(orderId, i, c.amount, msg.sender, digest);
    }

    function rule(uint256 orderId, uint256 i, uint256 toFreelancer, uint256 toEmployer) external nonReentrant {
        Case storage c = cases[orderId][i];
        if (c.status != CaseStatus.Open) revert CaseNotOpen();
        bool useBackup = c.backupArbitrator != address(0) && block.timestamp >= c.switchAt;
        if (msg.sender != (useBackup ? c.backupArbitrator : c.primaryArbitrator)) revert Unauthorized();

        c.status = CaseStatus.Closed;
        c.toFreelancer = toFreelancer;
        c.toEmployer = toEmployer;
        // Escrow validates the split. A failed allocation rolls back this entire ruling.
        IEscrow(escrow).resolve(orderId, i, toFreelancer, toEmployer);
        emit CaseClosed(orderId, i, c.amount, msg.sender, toFreelancer, toEmployer);
    }

    function getCase(uint256 orderId, uint256 i) external view returns (Case memory) {
        return cases[orderId][i];
    }
}
