// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ITapeOutProcessor — DRAFT, UNVERIFIED (M0)
/// @notice The exact `eval` signature is TBD in M1. It must be taken from
/// the ViperX reference implementation (TapeOutCircuitGuardian.sol) and the
/// TapeOut TAPs, then confirmed with a read call against the live factory
/// (0x1f09daefa827f02cbb40967cc91b259763760761) before any contract is
/// written. Do NOT deploy against this sketch.
interface ITapeOutProcessor {
    /// @dev PLACEHOLDER signature — replace with the real one in M1.
    /// ViperX docs describe `processor.eval` as a read call taking a
    /// circuit ID and little-endian encoded inputs.
    function eval(uint256 circuitId, bytes calldata input) external view returns (bytes memory);
}
