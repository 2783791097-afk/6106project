// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IEscrow} from "../interfaces/IEscrow.sol";
import {IDisputeResolution} from "../interfaces/IDisputeResolution.sol";

// Test only. Provides a fixed disputed milestone and a switchable callback failure.
contract RejectingEscrow {
    IEscrow.Order private order;
    bool public reject = true;
    error ResolveFailed();
    event Resolved(uint256 orderId, uint256 i, uint256 toFreelancer, uint256 toEmployer);

    constructor(address freelancer, address primary) {
        order.employer = msg.sender;
        order.freelancer = freelancer;
        order.primaryArbitrator = primary;
        order.arbitrationWindow = 600;
        order.status = IEscrow.OrderStatus.Active;
    }

    function open(IDisputeResolution dr) external {
        dr.openCase(1, 0, order.employer, keccak256("reason"));
    }

    function getOrder(uint256) external view returns (IEscrow.Order memory) {
        return order;
    }

    function getMilestone(uint256, uint256) external pure returns (IEscrow.Milestone memory m) {
        m.amount = 500e6;
        m.status = IEscrow.MilestoneStatus.Disputed;
    }

    function allowResolve() external {
        reject = false;
    }

    function resolve(uint256 orderId, uint256 i, uint256 toFreelancer, uint256 toEmployer) external {
        if (reject) revert ResolveFailed();
        emit Resolved(orderId, i, toFreelancer, toEmployer);
    }
}
