// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/MockTapeOutProcessor.sol";
import "../src/TapeLockGuardian.sol";
import "../src/TapeLockEscrow.sol";

/// @notice Deploys the M2 contracts to a local chain (Anvil) for the
/// M3 frontend journey test. Mock processor = the real 6-NAND netlist
/// (see circuits/2of3-majority.md). Circuit id 0 = "not taped out yet".
/// Fee recipient = deployer (the 1% release fee goes here).
contract Deploy is Script {
    function run() external {
        vm.startBroadcast();
        MockTapeOutProcessor processor = new MockTapeOutProcessor();
        TapeLockGuardian guardian = new TapeLockGuardian(address(processor), 0);
        TapeLockEscrow escrow = new TapeLockEscrow(address(guardian), msg.sender);
        vm.stopBroadcast();

        console.log("MockTapeOutProcessor:", address(processor));
        console.log("TapeLockGuardian:", address(guardian));
        console.log("TapeLockEscrow:", address(escrow));
        console.log("feeRecipient:", msg.sender);
    }
}
