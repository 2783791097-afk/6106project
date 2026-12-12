// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IDisputeResolution {
    enum CaseStatus { None, Open, Closed }

    struct Case {
        address employer;
        address freelancer;
        address primaryArbitrator;
        address backupArbitrator;
        address opener;
        bytes32 reasonHash;
        uint256 amount;
        uint256 arbitrationWindow;
        uint256 switchAt;
        uint256 toFreelancer;
        uint256 toEmployer;
        CaseStatus status;
    }

    error InvalidEscrow();
    error Unauthorized();
    error CaseAlreadyExists();
    error CaseNotOpen();
    error EmptyHash();
    error DuplicateEvidence();

    event CaseOpened(
        uint256 indexed orderId, uint256 indexed milestoneId, uint256 amount,
        address indexed opener, bytes32 reasonHash, uint256 switchAt
    );
    event EvidenceAdded(
        uint256 indexed orderId, uint256 indexed milestoneId, uint256 amount, address indexed author, bytes32 digest
    );
    event CaseClosed(
        uint256 indexed orderId, uint256 indexed milestoneId, uint256 amount,
        address indexed arbitrator, uint256 toFreelancer, uint256 toEmployer
    );

    function openCase(uint256 orderId, uint256 i, address opener, bytes32 reasonHash) external;
    function addEvidence(uint256 orderId, uint256 i, bytes32 digest) external;
    function rule(uint256 orderId, uint256 i, uint256 toFreelancer, uint256 toEmployer) external;
    function getCase(uint256 orderId, uint256 i) external view returns (Case memory);
    function escrow() external view returns (address);
}
