// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IEscrow} from "../interfaces/IEscrow.sol";

// Test only. Inject transfer faults without adding any controls to MockUSDC.
contract FaultyToken is ERC20 {
    enum Fault { None, Short, Excess, ReturnFalse, Reenter, FailWithdrawal }
    Fault public fault;

    constructor() ERC20("Faulty", "FAULT") {
        _mint(msg.sender, 1_000e6);
    }

    function setFault(Fault value) external {
        fault = value;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        super.transferFrom(from, to, amount);
        if (fault == Fault.Short) _burn(to, 1);
        if (fault == Fault.Excess) _mint(to, 1);
        if (fault == Fault.Reenter) IEscrow(to).fund(1);
        return fault != Fault.ReturnFalse;
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        if (fault == Fault.FailWithdrawal) return false;
        return super.transfer(to, amount);
    }
}
