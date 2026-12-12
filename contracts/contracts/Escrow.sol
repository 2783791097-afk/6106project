// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IDisputeRegistry {
    function openDispute(uint256 orderId, address client, address freelancer, string calldata reason) external;
}

contract Escrow {
    enum Status { Funded, Submitted, Disputed, Released, Refunded }
    struct Order {
        address payable client;
        address payable freelancer;
        uint256 amount;
        Status status;
        string description;
        string workURI;
    }

    address public owner;
    address public disputeContract;
    uint256 public nextOrderId = 1;
    mapping(uint256 => Order) private orders;

    event OrderCreated(uint256 indexed orderId, address indexed client, address indexed freelancer, uint256 amount);
    event WorkSubmitted(uint256 indexed orderId, string workURI);
    event PaymentReleased(uint256 indexed orderId, address indexed freelancer, uint256 amount);
    event DisputeOpened(uint256 indexed orderId, address indexed raisedBy);
    event DisputeSettled(uint256 indexed orderId, address indexed winner, uint256 amount);

    modifier onlyOwner() { require(msg.sender == owner, 'Only owner'); _; }
    modifier onlyDisputeContract() { require(msg.sender == disputeContract && disputeContract != address(0), 'Only dispute contract'); _; }

    constructor() { owner = msg.sender; }

    function setDisputeContract(address disputeAddress) external onlyOwner {
        require(disputeContract == address(0), 'Already configured');
        require(disputeAddress != address(0), 'Zero address');
        disputeContract = disputeAddress;
    }

    function createOrder(address freelancer, string calldata description) external payable returns (uint256) {
        require(freelancer != address(0) && freelancer != msg.sender, 'Invalid freelancer');
        require(msg.value > 0, 'Deposit required');
        require(bytes(description).length > 0, 'Description required');
        uint256 id = nextOrderId++;
        orders[id] = Order(payable(msg.sender), payable(freelancer), msg.value, Status.Funded, description, '');
        emit OrderCreated(id, msg.sender, freelancer, msg.value);
        return id;
    }

    function submitWork(uint256 id, string calldata workURI) external {
        Order storage o = orders[id];
        require(o.freelancer != address(0), 'Order not found');
        require(msg.sender == o.freelancer, 'Only freelancer');
        require(o.status == Status.Funded, 'Invalid status');
        require(bytes(workURI).length > 0, 'Work URI required');
        o.workURI = workURI;
        o.status = Status.Submitted;
        emit WorkSubmitted(id, workURI);
    }

    function releasePayment(uint256 id) external {
        Order storage o = orders[id];
        require(msg.sender == o.client, 'Only client');
        require(o.status == Status.Submitted, 'Work not submitted');
        o.status = Status.Released;
        uint256 amount = o.amount;
        o.amount = 0;
        (bool ok,) = o.freelancer.call{value: amount}('');
        require(ok, 'Transfer failed');
        emit PaymentReleased(id, o.freelancer, amount);
    }

    function openDispute(uint256 id, string calldata reason) external {
        Order storage o = orders[id];
        require(o.freelancer != address(0), 'Order not found');
        require(msg.sender == o.client || msg.sender == o.freelancer, 'Not a party');
        require(o.status == Status.Funded || o.status == Status.Submitted, 'Invalid status');
        require(disputeContract != address(0), 'Dispute not configured');
        require(bytes(reason).length > 0, 'Reason required');
        o.status = Status.Disputed;
        IDisputeRegistry(disputeContract).openDispute(id, o.client, o.freelancer, reason);
        emit DisputeOpened(id, msg.sender);
    }

    function settleDispute(uint256 id, address winner) external onlyDisputeContract {
        Order storage o = orders[id];
        require(o.status == Status.Disputed, 'Not disputed');
        require(winner == o.client || winner == o.freelancer, 'Invalid winner');
        o.status = winner == o.freelancer ? Status.Released : Status.Refunded;
        uint256 amount = o.amount;
        o.amount = 0;
        (bool ok,) = payable(winner).call{value: amount}('');
        require(ok, 'Transfer failed');
        emit DisputeSettled(id, winner, amount);
    }

    function getOrder(uint256 id) external view returns (address client, address freelancer, uint256 amount, Status status, string memory description, string memory workURI) {
        Order storage o = orders[id];
        require(o.freelancer != address(0), 'Order not found');
        return (o.client, o.freelancer, o.amount, o.status, o.description, o.workURI);
    }
}
