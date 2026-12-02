// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./ITapeOutProcessor.sol";

/// @title TapeLockGuardian — DRAFT, UNVERIFIED (M0)
/// @notice Wraps a TapeOut processor evaluation of the 2-of-3 majority
/// circuit. Mirrors the ViperX TapeOutCircuitGuardian pattern: the
/// release rule lives in NAND gates, not in this contract.
/// @dev Depends on the ITapeOutProcessor.eval signature confirmed in M1.
contract TapeLockGuardian {
    error CircuitApprovalRejected(uint8 approvalBits);

    ITapeOutProcessor public immutable processor;
    uint256 public immutable circuitId;

    constructor(address _processor, uint256 _circuitId) {
        processor = ITapeOutProcessor(_processor);
        circuitId = _circuitId;
    }

    /// @notice Evaluates the 2-of-3 circuit on the approval bits.
    /// @param approvalBits bit0 = client, bit1 = freelancer, bit2 = arbiter.
    /// @return approved true iff at least two bits are set (circuit output 1).
    function evaluate(uint8 approvalBits) public view returns (bool approved) {
        bytes memory input = abi.encodePacked(approvalBits);
        bytes memory output = processor.eval(circuitId, input);
        approved = output.length > 0 && output[0] == 0x01;
    }

    /// @notice Reverts unless the circuit approves; used by the escrow.
    function requireApproved(uint8 approvalBits) external view {
        if (!evaluate(approvalBits)) {
            revert CircuitApprovalRejected(approvalBits);
        }
    }
}
