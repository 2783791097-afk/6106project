// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IEscrowSettlement { function settleDispute(uint256 orderId, address winner) external; }

contract Dispute {
    struct Case { address client; address freelancer; bool exists; bool resolved; string reason; }
    address public immutable escrow;
    address public arbitrator;
    mapping(uint256 => Case) public cases;
    event DisputeRegistered(uint256 indexed orderId, address indexed client, address indexed freelancer);
    event DisputeResolved(uint256 indexed orderId, address winner);

    modifier onlyEscrow() { require(msg.sender == escrow, 'Only escrow'); _; }
    modifier onlyArbitrator() { require(msg.sender == arbitrator, 'Only arbitrator'); _; }

    constructor(address escrowAddress, address arbitratorAddress) {
        require(escrowAddress != address(0) && arbitratorAddress != address(0), 'Zero address');
        escrow = escrowAddress;
        arbitrator = arbitratorAddress;
    }

    function openDispute(uint256 id, address client, address freelancer, string calldata reason) external onlyEscrow {
        require(!cases[id].exists, 'Case exists');
        cases[id] = Case(client, freelancer, true, false, reason);
        emit DisputeRegistered(id, client, freelancer);
    }

    function resolveDispute(uint256 id, bool freelancerWins) external onlyArbitrator {
        Case storage c = cases[id];
        require(c.exists, 'Case not found');
        require(!c.resolved, 'Already resolved');
        c.resolved = true;
        address winner = freelancerWins ? c.freelancer : c.client;
        IEscrowSettlement(escrow).settleDispute(id, winner);
        emit DisputeResolved(id, winner);
    }
}
