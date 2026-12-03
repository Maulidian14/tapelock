// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ITapeOutProcessor — WORKING INTERFACE (M2)
/// @notice Minimal interface the guardian + mock depend on. It mirrors
/// what the TapeOut docs describe as `processor.eval`: a read call
/// taking a circuit ID and little-endian encoded inputs, returning the
/// circuit outputs as bytes.
/// @dev The exact real-processor `eval` signature is STILL UNVERIFIED
/// (M1 research, 3 Dec 2026: the ViperX reference could not be found
/// in public search; the live factory ABI is checked in M4). This
/// interface is deliberately the smallest possible surface so that
/// swapping in the real ABI in M4 touches exactly ONE file
/// (this interface) + the guardian's encoding helper, and no test
/// changes: the mock implements this same interface, so the whole
/// suite re-runs unchanged against the real processor.
/// Input encoding (this interface): one byte, bit0 = client (a),
/// bit1 = freelancer (b), bit2 = arbiter (c). Output: one byte,
/// 0x01 = circuit approves (release), 0x00 = circuit rejects.
interface ITapeOutProcessor {
    function eval(uint256 circuitId, bytes calldata input) external view returns (bytes memory);
}
