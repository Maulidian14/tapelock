// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/MockTapeOutProcessor.sol";
import "../src/TapeLockGuardian.sol";
import "../src/TapeLockEscrow.sol";

/// @title TapeLock M2 tests
/// @notice Covers: all 8 circuit vectors (000–111) through the guardian,
/// release success (2-of-3 and 3-of-3), release revert (1-of-3 and
/// 0-of-3, funds untouched), the 1% fee (exact, rounding, zero-fee
/// tiny amounts), and access / state protections (party-only approve,
/// no double-approve, no double-release, no double-fund, refund rules,
/// create validation). The demo nominal approved by the user
/// (0.01 OKB) is exercised as a value, not a contract constant.
contract TapeLockTest is Test {
    MockTapeOutProcessor internal mock;
    TapeLockGuardian internal guardian;
    TapeLockEscrow internal escrow;

    address internal client = makeAddr("client");
    address internal freelancer = makeAddr("freelancer");
    address internal arbiter = makeAddr("arbiter");
    address internal feeRecipient = makeAddr("feeRecipient");
    address internal outsider = makeAddr("outsider");

    uint256 internal constant CIRCUIT_ID = 1;
    uint256 internal constant DEADLINE = 7 days;

    function setUp() public {
        mock = new MockTapeOutProcessor();
        guardian = new TapeLockGuardian(address(mock), CIRCUIT_ID);
        escrow = new TapeLockEscrow(address(guardian), feeRecipient);
        vm.deal(client, 1000 ether);
        vm.deal(freelancer, 0);
        vm.deal(arbiter, 0);
        vm.deal(feeRecipient, 0);
        vm.deal(outsider, 10 ether); // so access-control reverts come from the contract, not OutOfFunds
    }

    // ---- helpers ----

    function _create(uint256 deadline) internal returns (uint256 id) {
        vm.prank(client);
        id = escrow.createEscrow(freelancer, arbiter, block.timestamp + deadline, "Milestone 1");
    }

    function _funded(uint256 amount) internal returns (uint256 id) {
        id = _create(DEADLINE);
        vm.prank(client);
        escrow.fund{value: amount}(id);
    }

    function _approve(uint256 id, address party) internal {
        vm.prank(party);
        escrow.approve(id);
    }

    function _state(uint256 id) internal view returns (uint256) {
        (, , , , , , TapeLockEscrow.State s, ) = escrow.escrows(id);
        return uint256(s);
    }

    function _approvals(uint256 id) internal view returns (uint8) {
        (, , , , , uint8 a, , ) = escrow.escrows(id);
        return a;
    }

    // ---- circuit vectors (truth table, circuits/2of3-majority.md) ----

    function testAllEightVectors() public view {
        // bits: bit0 client, bit1 freelancer, bit2 arbiter. MAJ = 1 iff >= 2 set.
        uint8[8] memory inputs = [uint8(0x00), 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07];
        bool[8] memory expected = [false, false, false, true, false, true, true, true];
        for (uint256 i = 0; i < 8; i++) {
            assertEq(guardian.evaluate(inputs[i]), expected[i], "vector mismatch");
        }
    }

    function testMockEvalRawBytes() public view {
        bytes memory out1 = mock.eval(CIRCUIT_ID, abi.encodePacked(uint8(0x03))); // 011 -> 1
        assertEq(out1, abi.encodePacked(uint8(0x01)));
        bytes memory out0 = mock.eval(CIRCUIT_ID, abi.encodePacked(uint8(0x01))); // 001 -> 0
        assertEq(out0, abi.encodePacked(uint8(0x00)));
    }

    function testGuardianMasksHighBits() public view {
        // 0xFF -> low 3 bits 111 -> approve; 0xF8 -> low 3 bits 000 -> reject.
        assertTrue(guardian.evaluate(0xFF));
        assertFalse(guardian.evaluate(0xF8));
        assertFalse(guardian.evaluate(0x08)); // only bit3 set -> masked to 000
    }

    function testGuardianRequireApprovedRevertsWithBits() public {
        vm.expectRevert(abi.encodeWithSelector(TapeLockGuardian.CircuitApprovalRejected.selector, uint8(0x01)));
        guardian.requireApproved(0x01);
    }

    // ---- release success ----

    function testReleaseTwoOfThree_ClientFreelancer() public {
        uint256 amount = 1 ether;
        uint256 id = _funded(amount);
        _approve(id, client);
        _approve(id, freelancer);
        assertEq(_approvals(id), 0x03);
        escrow.release(id);
        assertEq(_state(id), uint(TapeLockEscrow.State.Released));
        assertEq(freelancer.balance, 0.99 ether);
        assertEq(feeRecipient.balance, 0.01 ether);
        assertEq(address(escrow).balance, 0);
    }

    function testReleaseTwoOfThree_ClientArbiter() public {
        uint256 id = _funded(1 ether);
        _approve(id, client);
        _approve(id, arbiter);
        escrow.release(id);
        assertEq(freelancer.balance, 0.99 ether);
        assertEq(feeRecipient.balance, 0.01 ether);
    }

    function testReleaseTwoOfThree_FreelancerArbiter() public {
        uint256 id = _funded(1 ether);
        _approve(id, freelancer);
        _approve(id, arbiter);
        escrow.release(id);
        assertEq(freelancer.balance, 0.99 ether);
        assertEq(feeRecipient.balance, 0.01 ether);
    }

    function testReleaseThreeOfThree() public {
        uint256 id = _funded(1 ether);
        _approve(id, client);
        _approve(id, freelancer);
        _approve(id, arbiter);
        escrow.release(id);
        assertEq(freelancer.balance, 0.99 ether);
        assertEq(feeRecipient.balance, 0.01 ether);
    }

    function testReleaseCallableByAnyone() public {
        uint256 id = _funded(1 ether);
        _approve(id, client);
        _approve(id, freelancer);
        vm.prank(outsider);
        escrow.release(id);
        assertEq(_state(id), uint(TapeLockEscrow.State.Released));
    }

    // ---- release revert (circuit says no) ----

    function testReleaseRevertsOneOfThree() public {
        address[3] memory parties = [client, freelancer, arbiter];
        uint8[3] memory bits = [uint8(0x01), 0x02, 0x04];
        for (uint256 i = 0; i < 3; i++) {
            uint256 id = _funded(1 ether);
            _approve(id, parties[i]);
            vm.expectRevert(
                abi.encodeWithSelector(TapeLockGuardian.CircuitApprovalRejected.selector, bits[i])
            );
            escrow.release(id);
            // No funds moved, escrow still Funded.
            assertEq(_state(id), uint(TapeLockEscrow.State.Funded));
            assertEq(address(escrow).balance, (i + 1) * 1 ether);
            assertEq(freelancer.balance, 0);
            assertEq(feeRecipient.balance, 0);
        }
    }

    function testReleaseRevertsZeroApprovals() public {
        uint256 id = _funded(1 ether);
        vm.expectRevert(
            abi.encodeWithSelector(TapeLockGuardian.CircuitApprovalRejected.selector, uint8(0x00))
        );
        escrow.release(id);
        assertEq(_state(id), uint(TapeLockEscrow.State.Funded));
        assertEq(address(escrow).balance, 1 ether);
    }

    function testReleaseAfterFailedAttemptStillSucceeds() public {
        uint256 id = _funded(1 ether);
        _approve(id, client);
        vm.expectRevert(
            abi.encodeWithSelector(TapeLockGuardian.CircuitApprovalRejected.selector, uint8(0x01))
        );
        escrow.release(id);
        _approve(id, freelancer);
        escrow.release(id);
        assertEq(freelancer.balance, 0.99 ether);
    }

    // ---- fee ----

    function testFeeExactDemoNominal() public {
        // The user-approved demo nominal: 0.01 OKB. Fee 1% = 0.0001, net 0.0099.
        uint256 id = _funded(0.01 ether);
        _approve(id, client);
        _approve(id, arbiter);
        escrow.release(id);
        assertEq(feeRecipient.balance, 0.0001 ether);
        assertEq(freelancer.balance, 0.0099 ether);
        assertEq(address(escrow).balance, 0);
    }

    function testFeeRoundingDown() public {
        // 1_000_001 wei: fee = floor(1_000_001 * 100 / 10_000) = 10_000 wei.
        uint256 id = _funded(1_000_001);
        _approve(id, client);
        _approve(id, freelancer);
        escrow.release(id);
        assertEq(feeRecipient.balance, 10_000);
        assertEq(freelancer.balance, 990_001);
    }

    function testFeeZeroOnTinyAmount() public {
        // 50 wei: fee floors to 0, freelancer gets everything.
        uint256 id = _funded(50);
        _approve(id, client);
        _approve(id, freelancer);
        escrow.release(id);
        assertEq(feeRecipient.balance, 0);
        assertEq(freelancer.balance, 50);
    }

    function testLargeAmountRelease() public {
        uint256 id = _funded(100 ether);
        _approve(id, client);
        _approve(id, freelancer);
        escrow.release(id);
        assertEq(freelancer.balance, 99 ether);
        assertEq(feeRecipient.balance, 1 ether);
    }

    // ---- state / access protections ----

    function testDoubleReleaseReverts() public {
        uint256 id = _funded(1 ether);
        _approve(id, client);
        _approve(id, freelancer);
        escrow.release(id);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.NotFunded.selector));
        escrow.release(id);
        assertEq(freelancer.balance, 0.99 ether); // no double-spend
    }

    function testApproveAccess() public {
        uint256 id = _funded(1 ether);
        vm.prank(outsider);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.NotParty.selector));
        escrow.approve(id);

        _approve(id, client);
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.AlreadyApproved.selector));
        escrow.approve(id);
    }

    function testApproveBeforeFundReverts() public {
        uint256 id = _create(DEADLINE);
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.NotFunded.selector));
        escrow.approve(id);
    }

    function testFundAccess() public {
        uint256 id = _create(DEADLINE);
        vm.prank(outsider);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.OnlyClient.selector));
        escrow.fund{value: 1 ether}(id);

        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.ZeroValue.selector));
        escrow.fund{value: 0}(id);

        vm.prank(client);
        escrow.fund{value: 1 ether}(id);
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.NotCreated.selector));
        escrow.fund{value: 1 ether}(id);
    }

    function testRefundAfterDeadline() public {
        uint256 id = _funded(1 ether);
        uint256 clientBefore = client.balance;
        vm.warp(block.timestamp + DEADLINE + 1);
        vm.prank(client);
        escrow.refund(id);
        assertEq(_state(id), uint(TapeLockEscrow.State.Refunded));
        assertEq(client.balance, clientBefore + 1 ether);
        assertEq(address(escrow).balance, 0);
    }

    function testRefundBeforeDeadlineReverts() public {
        uint256 id = _funded(1 ether);
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.DeadlineNotReached.selector));
        escrow.refund(id);
    }

    function testRefundOnlyClient() public {
        uint256 id = _funded(1 ether);
        vm.warp(block.timestamp + DEADLINE + 1);
        vm.prank(arbiter);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.OnlyClient.selector));
        escrow.refund(id);
        vm.prank(freelancer);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.OnlyClient.selector));
        escrow.refund(id);
    }

    function testRefundAfterReleaseReverts() public {
        uint256 id = _funded(1 ether);
        _approve(id, client);
        _approve(id, freelancer);
        escrow.release(id);
        vm.warp(block.timestamp + DEADLINE + 1);
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.NotFunded.selector));
        escrow.refund(id);
    }

    function testReleaseAfterRefundReverts() public {
        uint256 id = _funded(1 ether);
        _approve(id, client);
        _approve(id, freelancer);
        vm.warp(block.timestamp + DEADLINE + 1);
        vm.prank(client);
        escrow.refund(id);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.NotFunded.selector));
        escrow.release(id);
    }

    function testCreateValidation() public {
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.InvalidParty.selector));
        escrow.createEscrow(address(0), arbiter, block.timestamp + DEADLINE, "x");

        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.InvalidParty.selector));
        escrow.createEscrow(freelancer, address(0), block.timestamp + DEADLINE, "x");

        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.DuplicateParty.selector));
        escrow.createEscrow(arbiter, arbiter, block.timestamp + DEADLINE, "x");

        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.DuplicateParty.selector));
        escrow.createEscrow(client, arbiter, block.timestamp + DEADLINE, "x");

        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.DuplicateParty.selector));
        escrow.createEscrow(freelancer, client, block.timestamp + DEADLINE, "x");

        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(TapeLockEscrow.DeadlineInPast.selector));
        escrow.createEscrow(freelancer, arbiter, block.timestamp, "x");
    }

    function testConstructorValidation() public {
        vm.expectRevert("zero processor");
        new TapeLockGuardian(address(0), CIRCUIT_ID);
        vm.expectRevert("zero guardian");
        new TapeLockEscrow(address(0), feeRecipient);
        vm.expectRevert("zero fee recipient");
        new TapeLockEscrow(address(guardian), address(0));
    }
}
