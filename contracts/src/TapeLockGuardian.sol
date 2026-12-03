// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./ITapeOutProcessor.sol";

/// @title TapeLockGuardian — M2
/// @notice Wraps a TapeOut processor evaluation of the 2-of-3 majority
/// circuit. The release rule lives in NAND gates, not in this contract:
/// this contract only encodes the approval bits, asks the processor,
/// and reads the single output byte.
/// @dev M2 note: the processor here is the mock (MockTapeOutProcessor)
/// implementing ITapeOutProcessor. In M4 the same guardian is pointed
/// at the real processor address + circuit ID; the interface is
/// identical, so no guardian logic changes.
contract TapeLockGuardian {
    error CircuitApprovalRejected(uint8 approvalBits);

    ITapeOutProcessor public immutable processor;
    uint256 public immutable circuitId;

    constructor(address _processor, uint256 _circuitId) {
        require(_processor != address(0), "zero processor");
        processor = ITapeOutProcessor(_processor);
        circuitId = _circuitId;
    }

    /// @notice Evaluates the 2-of-3 circuit on the approval bits.
    /// @param approvalBits bit0 = client, bit1 = freelancer, bit2 = arbiter.
    ///        Only the low 3 bits are sent to the circuit; higher bits
    ///        are masked off so stray flags can never reach the circuit.
    /// @return approved true iff at least two bits are set (circuit output 1).
    function evaluate(uint8 approvalBits) public view returns (bool approved) {
        uint8 bits = approvalBits & 0x07;
        bytes memory input = abi.encodePacked(bits);
        bytes memory output = processor.eval(circuitId, input);
        approved = output.length > 0 && output[0] == 0x01;
    }

    /// @notice Reverts unless the circuit approves; used by the escrow.
    function requireApproved(uint8 approvalBits) external view {
        if (!evaluate(approvalBits)) {
            revert CircuitApprovalRejected(approvalBits & 0x07);
        }
    }
}
