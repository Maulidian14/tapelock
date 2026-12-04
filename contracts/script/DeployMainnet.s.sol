// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/TapeLockGuardian.sol";
import "../src/TapeLockEscrow.sol";

/// @title DeployMainnet — TapeLock M4 (X Layer mainnet, chain 196)
/// @notice Deploys TapeLockGuardian + TapeLockEscrow against the REAL
/// taped-out TapeOut processor. Reads the processor address and circuit
/// ID from environment variables (values from the tape-out step, Blok 5):
///
///   PROCESSOR_ADDRESS=<processor address from tapeout.net Canvas>
///   CIRCUIT_ID=<circuit ID of the taped-out 2-of-3 circuit>
///
///   cd contracts
///   PROCESSOR_ADDRESS=0x... CIRCUIT_ID=<id> forge script script/DeployMainnet.s.sol \
///     --rpc-url https://rpc.xlayer.tech \
///     --keystore ~/.foundry/keystores/tapelock --broadcast
///
/// @dev READ BEFORE USE (M4, Sat 5 Dec 2026):
///   - This script WAITS for the ITapeOutProcessor.sol patch from the
///     B1/B2/B3 laptop checks (exact eval() signature + input encoding
///     from the live processor ABI). Do NOT run it before the patch is
///     pushed and `forge test` is green again (still 27/27).
///   - It deploys NO mock. The old script/Deploy.s.sol deploys the MOCK
///     processor + circuit 0 for Anvil/M3 ONLY — NEVER run Deploy.s.sol
///     on mainnet.
///   - The 1% release fee goes to the operator's main wallet
///     (0x6203092818763Ca0A62521489BD4E9E6739ac31C), NOT to the deployer.
///     The VM wallet only pays gas. The fee recipient is logged below;
///     change it only by editing this script before broadcast.
///   - No funds are moved by this script: it only deploys the two
///     contracts. Funding an escrow (0.01 OKB demo) is a separate step
///     in the frontend journey test (M4 Blok 7).
contract DeployMainnet is Script {
    function run() external {
        address processorAddress = vm.envAddress("PROCESSOR_ADDRESS");
        uint256 circuitId = vm.envUint("CIRCUIT_ID");
        require(processorAddress != address(0), "PROCESSOR_ADDRESS is zero");
        // Circuit 0 is this codebase's own sentinel for "not taped out
        // yet" (Deploy.s.sol). A real tape-out always returns a nonzero ID.
        require(circuitId != 0, "CIRCUIT_ID is 0 (not taped out yet?)");
        // Mainnet safety guards (Kiro CLI review, 4 Dec 2026): never
        // deploy on the wrong chain or against a processor with no code.
        require(block.chainid == 196, "not X Layer mainnet (chain 196)");
        require(processorAddress.code.length > 0, "processor has no code");

        // Fee recipient is the operator's main wallet, NOT the deployer:
        // the VM wallet deploys (pays gas) but all 1% fees go to the user.
        address feeRecipient = 0x6203092818763Ca0A62521489BD4E9E6739ac31C;

        vm.startBroadcast();
        TapeLockGuardian guardian = new TapeLockGuardian(processorAddress, circuitId);
        TapeLockEscrow escrow = new TapeLockEscrow(address(guardian), feeRecipient);
        vm.stopBroadcast();

        console.log("processor:", processorAddress);
        console.log("circuitId:", circuitId);
        console.log("TapeLockGuardian:", address(guardian));
        console.log("TapeLockEscrow:", address(escrow));
        console.log("feeRecipient:", feeRecipient);

        // Read-only smoke check against the REAL processor (no state
        // change, no funds). 0x07 = all three approve -> circuit must
        // output 1; 0x01 = client only -> circuit must output 0.
        // Wrapped in try/catch so a processor/encoding surprise never
        // reverts the deployment — it only logs a warning. If either
        // check mismatches, STOP and re-check B1 (eval signature /
        // input encoding) before funding any escrow.
        try guardian.evaluate(0x07) returns (bool approvedAll) {
            console.log("smoke evaluate(0x07) approved:", approvedAll);
            if (!approvedAll) {
                console.log("WARNING: evaluate(0x07) should be true - check B1 encoding / circuit ID");
            }
        } catch {
            console.log("WARNING: evaluate(0x07) reverted - processor.eval may differ from the placeholder; check B1");
        }
        try guardian.evaluate(0x01) returns (bool approvedOne) {
            console.log("smoke evaluate(0x01) approved:", approvedOne);
            if (approvedOne) {
                console.log("WARNING: evaluate(0x01) should be false - check B1 encoding / circuit ID");
            }
        } catch {
            console.log("WARNING: evaluate(0x01) reverted - processor.eval may differ from the placeholder; check B1");
        }
    }
}
