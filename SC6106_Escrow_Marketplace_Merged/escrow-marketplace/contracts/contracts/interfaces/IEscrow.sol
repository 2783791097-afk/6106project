// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IEscrow {
    enum OrderStatus { AwaitingFunding, Active, Settled, Cancelled }
    enum MilestoneStatus { Planned, Pending, Submitted, Disputed, Settled }
    enum AllocationKind { Approval, DeliveryTimeout, ReviewTimeout, Ruling }

    struct MilestoneInput {
        uint256 amount;
        uint256 dueAt;
    }

    struct OrderInput {
        address freelancer;
        address primaryArbitrator;
        address backupArbitrator;
        bytes32 termsHash;
        uint256 reviewWindow;
        uint256 arbitrationWindow;
        uint256 totalAmount;
        MilestoneInput[] milestones;
    }

    struct Order {
        address employer;
        address freelancer;
        address primaryArbitrator;
        address backupArbitrator;
        bytes32 termsHash;
        uint256 reviewWindow;
        uint256 arbitrationWindow;
        uint256 totalAmount;
        uint256 milestoneCount;
        uint256 settledCount;
        OrderStatus status;
    }

    struct Milestone {
        uint256 amount;
        uint256 dueAt;
        bytes32 deliveryHash;
        uint256 reviewEnd;
        uint256 toFreelancer;
        uint256 toEmployer;
        MilestoneStatus status;
    }

    error Unauthorized();
    error InvalidToken();
    error InvalidResolver();
    error AlreadyBound();
    error ResolverNotBound();
    error InvalidRoles();
    error InvalidWindow();
    error EmptyHash();
    error InvalidMilestoneCount();
    error InvalidAmount();
    error InvalidDeadline();
    error TotalMismatch();
    error UnknownOrder();
    error UnknownMilestone();
    error InvalidOrderStatus();
    error InvalidMilestoneStatus();
    error DeadlinePassed();
    error TooEarly();
    error FundingMismatch();
    error InvalidSplit();
    error NothingToWithdraw();

    // Reserved orderId 0 identifies the one global binding.
    event ResolverBound(uint256 indexed orderId, address indexed resolver);
    event OrderCreated(
        uint256 indexed orderId, address indexed employer, address indexed freelancer,
        address primaryArbitrator, address backupArbitrator, bytes32 termsHash,
        uint256 reviewWindow, uint256 arbitrationWindow, uint256 totalAmount, uint256 milestoneCount
    );
    event MilestonePlanned(uint256 indexed orderId, uint256 indexed milestoneId, uint256 amount, uint256 dueAt);
    event OrderCancelled(uint256 indexed orderId);
    event Funded(uint256 indexed orderId, uint256 amount);
    event Submitted(
        uint256 indexed orderId, uint256 indexed milestoneId, uint256 amount, bytes32 deliveryHash, uint256 reviewEnd
    );
    event DisputeRaised(
        uint256 indexed orderId, uint256 indexed milestoneId, uint256 amount, address indexed opener, bytes32 reasonHash
    );
    event Allocated(
        uint256 indexed orderId, uint256 indexed milestoneId, uint256 amount,
        uint256 toFreelancer, uint256 toEmployer, AllocationKind kind
    );
    event OrderSettled(uint256 indexed orderId);
    event Withdrawn(uint256 indexed orderId, address indexed account, uint256 amount);

    function bindResolver(address dr) external;
    function createOrder(OrderInput calldata input) external returns (uint256 orderId);
    function cancelOrder(uint256 orderId) external;
    function fund(uint256 orderId) external;
    function submit(uint256 orderId, uint256 i, bytes32 deliveryHash) external;
    function approveMilestone(uint256 orderId, uint256 i) external;
    function claimReviewTimeout(uint256 orderId, uint256 i) external;
    function refundOverdue(uint256 orderId, uint256 i) external;
    function raiseDispute(uint256 orderId, uint256 i, bytes32 reasonHash) external;
    function resolve(uint256 orderId, uint256 i, uint256 toFreelancer, uint256 toEmployer) external;
    function withdraw(uint256 orderId) external;

    function token() external view returns (address);
    function initializer() external view returns (address);
    function resolver() external view returns (address);
    function nextOrderId() external view returns (uint256);
    function MAX_WINDOW() external view returns (uint256);
    function getOrder(uint256 orderId) external view returns (Order memory);
    function getMilestone(uint256 orderId, uint256 i) external view returns (Milestone memory);
    function getOrderWithMilestones(uint256 orderId)
        external view returns (Order memory order, Milestone[] memory milestones);
    function claimableOf(uint256 orderId, address account) external view returns (uint256);
}
