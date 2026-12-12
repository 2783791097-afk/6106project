// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IEscrow} from "./interfaces/IEscrow.sol";
import {IDisputeResolution} from "./interfaces/IDisputeResolution.sol";

contract Escrow is IEscrow, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_WINDOW = 365 days;
    address public immutable token;
    address public immutable initializer;
    address public resolver;
    uint256 public nextOrderId = 1;

    mapping(uint256 => Order) private orders;
    mapping(uint256 => Milestone[]) private items;
    mapping(uint256 => mapping(address => uint256)) private credits;

    constructor(address tokenAddress) {
        if (tokenAddress.code.length == 0) revert InvalidToken();
        token = tokenAddress;
        initializer = msg.sender;
    }

    function bindResolver(address dr) external nonReentrant {
        if (msg.sender != initializer) revert Unauthorized();
        if (resolver != address(0)) revert AlreadyBound();
        if (dr.code.length == 0 || IDisputeResolution(dr).escrow() != address(this)) revert InvalidResolver();
        resolver = dr;
        emit ResolverBound(0, dr);
    }

    function createOrder(OrderInput calldata input) external nonReentrant returns (uint256 orderId) {
        if (resolver == address(0)) revert ResolverNotBound();
        _validate(input);
        orderId = nextOrderId++;
        Order storage o = orders[orderId];
        o.employer = msg.sender;
        o.freelancer = input.freelancer;
        o.primaryArbitrator = input.primaryArbitrator;
        o.backupArbitrator = input.backupArbitrator;
        o.termsHash = input.termsHash;
        o.reviewWindow = input.reviewWindow;
        o.arbitrationWindow = input.arbitrationWindow;
        o.totalAmount = input.totalAmount;
        o.milestoneCount = input.milestones.length;
        o.status = OrderStatus.AwaitingFunding;
        emit OrderCreated(
            orderId, msg.sender, o.freelancer, o.primaryArbitrator, o.backupArbitrator,
            o.termsHash, o.reviewWindow, o.arbitrationWindow, o.totalAmount, o.milestoneCount
        );

        for (uint256 i; i < input.milestones.length; ++i) {
            Milestone storage m = items[orderId].push();
            m.amount = input.milestones[i].amount;
            m.dueAt = input.milestones[i].dueAt;
            m.status = MilestoneStatus.Planned;
            emit MilestonePlanned(orderId, i, m.amount, m.dueAt);
        }
    }

    function _validate(OrderInput calldata input) private view {
        address f = input.freelancer;
        address p = input.primaryArbitrator;
        address b = input.backupArbitrator;
        if (f == address(0) || p == address(0) || f == msg.sender || p == msg.sender || f == p
            || b == msg.sender || b == f || b == p) revert InvalidRoles();
        if (input.termsHash == bytes32(0)) revert EmptyHash();
        if (input.reviewWindow == 0 || input.reviewWindow > MAX_WINDOW
            || input.arbitrationWindow == 0 || input.arbitrationWindow > MAX_WINDOW) revert InvalidWindow();
        if (input.milestones.length == 0 || input.milestones.length > 10) revert InvalidMilestoneCount();

        // Subtract from the declared total so even extreme inputs fail with a custom error.
        uint256 remaining = input.totalAmount;
        for (uint256 i; i < input.milestones.length; ++i) {
            MilestoneInput calldata m = input.milestones[i];
            if (m.amount == 0) revert InvalidAmount();
            if (m.dueAt <= block.timestamp) revert InvalidDeadline();
            if (m.amount > remaining) revert TotalMismatch();
            remaining -= m.amount;
        }
        if (remaining != 0) revert TotalMismatch();
    }

    function cancelOrder(uint256 orderId) external nonReentrant {
        Order storage o = _unfundedOrder(orderId);
        o.status = OrderStatus.Cancelled;
        emit OrderCancelled(orderId);
    }

    function fund(uint256 orderId) external nonReentrant {
        Order storage o = _unfundedOrder(orderId);
        IERC20 asset = IERC20(token);
        uint256 beforeBalance = asset.balanceOf(address(this));
        for (uint256 i; i < o.milestoneCount; ++i) {
            Milestone storage m = items[orderId][i];
            if (block.timestamp >= m.dueAt) revert DeadlinePassed();
            m.status = MilestoneStatus.Pending;
        }
        o.status = OrderStatus.Active;
        asset.safeTransferFrom(msg.sender, address(this), o.totalAmount);
        uint256 afterBalance = asset.balanceOf(address(this));
        if (afterBalance < beforeBalance || afterBalance - beforeBalance != o.totalAmount) revert FundingMismatch();
        emit Funded(orderId, o.totalAmount);
    }

    function submit(uint256 orderId, uint256 i, bytes32 deliveryHash) external nonReentrant {
        Order storage o = _order(orderId);
        if (msg.sender != o.freelancer) revert Unauthorized();
        Milestone storage m = _activeItem(orderId, i, MilestoneStatus.Pending);
        if (block.timestamp >= m.dueAt) revert DeadlinePassed();
        if (deliveryHash == bytes32(0)) revert EmptyHash();
        m.status = MilestoneStatus.Submitted;
        m.deliveryHash = deliveryHash;
        m.reviewEnd = block.timestamp + o.reviewWindow;
        emit Submitted(orderId, i, m.amount, deliveryHash, m.reviewEnd);
    }

    function approveMilestone(uint256 orderId, uint256 i) external nonReentrant {
        if (msg.sender != _order(orderId).employer) revert Unauthorized();
        Milestone storage m = _activeItem(orderId, i, MilestoneStatus.Submitted);
        if (block.timestamp >= m.reviewEnd) revert DeadlinePassed();
        _allocate(orderId, i, AllocationKind.Approval, m.amount, 0);
    }

    function claimReviewTimeout(uint256 orderId, uint256 i) external nonReentrant {
        if (msg.sender != _order(orderId).freelancer) revert Unauthorized();
        Milestone storage m = _activeItem(orderId, i, MilestoneStatus.Submitted);
        if (block.timestamp < m.reviewEnd) revert TooEarly();
        _allocate(orderId, i, AllocationKind.ReviewTimeout, m.amount, 0);
    }

    function refundOverdue(uint256 orderId, uint256 i) external nonReentrant {
        if (msg.sender != _order(orderId).employer) revert Unauthorized();
        Milestone storage m = _activeItem(orderId, i, MilestoneStatus.Pending);
        if (block.timestamp < m.dueAt) revert TooEarly();
        _allocate(orderId, i, AllocationKind.DeliveryTimeout, 0, m.amount);
    }

    function raiseDispute(uint256 orderId, uint256 i, bytes32 reasonHash) external nonReentrant {
        _checkParty(orderId);
        Milestone storage m = _activeItem(orderId, i, MilestoneStatus.Submitted);
        if (block.timestamp >= m.reviewEnd) revert DeadlinePassed();
        if (reasonHash == bytes32(0)) revert EmptyHash();
        m.status = MilestoneStatus.Disputed;
        emit DisputeRaised(orderId, i, m.amount, msg.sender, reasonHash);
        IDisputeResolution(resolver).openCase(orderId, i, msg.sender, reasonHash);
    }

    function resolve(uint256 orderId, uint256 i, uint256 toFreelancer, uint256 toEmployer) external nonReentrant {
        if (msg.sender != resolver) revert Unauthorized();
        _allocate(orderId, i, AllocationKind.Ruling, toFreelancer, toEmployer);
    }

    function _allocate(
        uint256 orderId, uint256 i, AllocationKind kind, uint256 toFreelancer, uint256 toEmployer
    ) internal {
        MilestoneStatus source = MilestoneStatus.Submitted;
        if (kind == AllocationKind.DeliveryTimeout) source = MilestoneStatus.Pending;
        if (kind == AllocationKind.Ruling) source = MilestoneStatus.Disputed;

        Order storage o = _order(orderId);
        Milestone storage m = _activeItem(orderId, i, source);
        if (toFreelancer > m.amount || toEmployer != m.amount - toFreelancer) revert InvalidSplit();
        m.status = MilestoneStatus.Settled;
        m.toFreelancer = toFreelancer;
        m.toEmployer = toEmployer;
        credits[orderId][o.freelancer] += toFreelancer;
        credits[orderId][o.employer] += toEmployer;
        emit Allocated(orderId, i, m.amount, toFreelancer, toEmployer, kind);

        if (++o.settledCount == o.milestoneCount) {
            o.status = OrderStatus.Settled;
            emit OrderSettled(orderId);
        }
    }

    function withdraw(uint256 orderId) external nonReentrant {
        _checkParty(orderId);
        uint256 amount = credits[orderId][msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        credits[orderId][msg.sender] = 0;
        IERC20(token).safeTransfer(msg.sender, amount);
        emit Withdrawn(orderId, msg.sender, amount);
    }

    function _order(uint256 orderId) private view returns (Order storage o) {
        o = orders[orderId];
        if (o.employer == address(0)) revert UnknownOrder();
    }

    function _unfundedOrder(uint256 orderId) private view returns (Order storage o) {
        o = _order(orderId);
        if (msg.sender != o.employer) revert Unauthorized();
        if (o.status != OrderStatus.AwaitingFunding) revert InvalidOrderStatus();
    }

    function _checkParty(uint256 orderId) private view {
        Order storage o = _order(orderId);
        if (msg.sender != o.employer && msg.sender != o.freelancer) revert Unauthorized();
    }

    function _activeItem(uint256 orderId, uint256 i, MilestoneStatus expected)
        private view returns (Milestone storage m)
    {
        if (orders[orderId].status != OrderStatus.Active) revert InvalidOrderStatus();
        if (i >= items[orderId].length) revert UnknownMilestone();
        m = items[orderId][i];
        if (m.status != expected) revert InvalidMilestoneStatus();
    }

    function getOrder(uint256 orderId) external view returns (Order memory) {
        return _order(orderId);
    }

    function getMilestone(uint256 orderId, uint256 i) external view returns (Milestone memory) {
        if (i >= _order(orderId).milestoneCount) revert UnknownMilestone();
        return items[orderId][i];
    }

    function getOrderWithMilestones(uint256 orderId)
        external view returns (Order memory order, Milestone[] memory milestones)
    {
        return (_order(orderId), items[orderId]);
    }

    function claimableOf(uint256 orderId, address account) external view returns (uint256) {
        _order(orderId);
        return credits[orderId][account];
    }
}
