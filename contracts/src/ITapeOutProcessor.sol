// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ITapeOutProcessor — VERIFIED INTERFACE (M4, 5 Dec 2026)
/// @notice Minimal interface the guardian + mock depend on. It mirrors
/// the REAL TapeOut processor `eval`, verified live from the VM against
/// the official tapeout.net frontend ABI + live `cast` calls on X Layer
/// mainnet (chain 196) — see files/B1-B2-B3-verified-2026-12-05.md.
///   Real signature: `eval(uint256 id, bytes inputs) view returns (bytes)`
///   (identical selector to this interface; only the parameter names differ).
///   Factory (ERC-1967 proxy): 0x1f09daefa827f02cbb40967cc91b259763760761,
///   implementation 0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a.
/// @dev Input encoding — BIT-PACKED little-endian, PROVEN live:
///   `eval(1, 0x0001)` (2 bytes [00,01]) returned 0x00 on the XOR circuit,
///   which rules out 1-byte-per-bit (that would have returned 0x01).
///   One byte carries all bits: bit0 = client (a), bit1 = freelancer (b),
///   bit2 = arbiter (c). Output: one byte, 0x01 = circuit approves
///   (release), 0x00 = circuit rejects. The guardian already encodes
///   exactly this way (`abi.encodePacked(bits)`); no encoding change
///   was needed — only this doc update.
interface ITapeOutProcessor {
    function eval(uint256 circuitId, bytes calldata input) external view returns (bytes memory);
}
