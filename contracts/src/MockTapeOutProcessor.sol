// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./ITapeOutProcessor.sol";

/// @title MockTapeOutProcessor — LOCAL TEST DOUBLE (M2)
/// @notice Faithfully mirrors the 2-of-3 majority circuit of
/// `circuits/2of3-majority.md`: the majority is computed gate by gate
/// through the SAME 6 two-input NAND gates — not with a shortcut
/// (e.g. popcount >= 2). It exists so `forge test` exercises the
/// guardian and escrow exactly as the real processor will in M4.
/// @dev Input encoding (matches the interface): one byte,
/// little-endian, bit0 = client (a), bit1 = freelancer (b),
/// bit2 = arbiter (c). Output: one byte, 0x01 = release, 0x00 = reject.
/// `circuitId` is accepted and ignored — the mock models exactly one
/// circuit (the 2-of-3 majority). When the real processor ABI is
/// confirmed in M4, this contract is replaced by the real processor
/// address; the guardian interface does not change.
contract MockTapeOutProcessor is ITapeOutProcessor {
    function eval(uint256 /* circuitId */, bytes calldata input) external pure override returns (bytes memory) {
        require(input.length >= 1, "empty input");
        uint8 bits = uint8(input[0]);
        bool a = (bits & 0x01) != 0;
        bool b = (bits & 0x02) != 0;
        bool c = (bits & 0x04) != 0;
        return abi.encodePacked(majority(a, b, c) ? uint8(1) : uint8(0));
    }

    /// @notice The 6-NAND netlist from circuits/2of3-majority.md, gate for gate.
    /// @dev MAJ = NOT( NOT(ab) · NOT(bc) · NOT(ca) ).
    function majority(bool a, bool b, bool c) public pure returns (bool) {
        bool n1 = _nand(a, b); // NOT(ab)
        bool n2 = _nand(b, c); // NOT(bc)
        bool n3 = _nand(c, a); // NOT(ca)
        bool q = _nand(n1, n2);
        bool r = _nand(q, q); // = n1 AND n2
        return _nand(r, n3); // = NOT(n1·n2·n3) = MAJ
    }

    function _nand(bool x, bool y) internal pure returns (bool) {
        return !(x && y);
    }
}
