// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Test only. Exercises rollback after Escrow marks an item Disputed.
contract RevertingResolver {
    address public immutable escrow;
    error OpenFailed();

    constructor(address escrowAddress) {
        escrow = escrowAddress;
    }

    function openCase(uint256, uint256, address, bytes32) external pure {
        revert OpenFailed();
    }
}
