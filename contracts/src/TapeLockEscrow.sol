// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./TapeLockGuardian.sol";

/// @title TapeLockEscrow — DRAFT, UNVERIFIED (M0)
/// @notice Milestone escrow on X Layer. Funds release only when the
/// TapeOut 2-of-3 approval circuit outputs 1 (see
/// circuits/2of3-majority.md). 1% fee on release.
/// @dev Native OKB only in v1 (USDT on X Layer is a stretch).
/// Deadline/refund and fee logic are sketched here and finalised in M2
/// after the guardian interface is confirmed in M1.
contract TapeLockEscrow {
    error NotParty();
    error AlreadyApproved();
    error NotFunded();
    error DeadlineNotReached();
    error DeadlineReached();

    uint256 public constant FEE_BPS = 100; // 1%
    uint256 public constant BPS_DENOMINATOR = 10_000;

    enum State {
        Created,
        Funded,
        Released,
        Refunded
    }

    struct Escrow {
        address client;
        address freelancer;
        address arbiter;
        uint256 amount;
        uint256 deadline;
        uint8 approvals; // bit0 client, bit1 freelancer, bit2 arbiter
        State state;
        string title;
    }

    TapeLockGuardian public immutable guardian;
    address public immutable feeRecipient;
    uint256 public nextEscrowId;
    mapping(uint256 => Escrow) public escrows;

    event EscrowCreated(uint256 indexed id, address indexed client, address indexed freelancer, uint256 amount);
    event Funded(uint256 indexed id, uint256 amount);
    event Approved(uint256 indexed id, address indexed party, uint8 approvals);
    event Released(uint256 indexed id, uint256 netAmount, uint256 fee);
    event Refunded(uint256 indexed id);

    constructor(address _guardian, address _feeRecipient) {
        guardian = TapeLockGuardian(_guardian);
        feeRecipient = _feeRecipient;
    }

    function createEscrow(
        address freelancer,
        address arbiter,
        uint256 deadline,
        string calldata title
    ) external returns (uint256 id) {
        id = nextEscrowId++;
        escrows[id] = Escrow({
            client: msg.sender,
            freelancer: freelancer,
            arbiter: arbiter,
            amount: 0,
            deadline: deadline,
            approvals: 0,
            state: State.Created,
            title: title
        });
        emit EscrowCreated(id, msg.sender, freelancer, 0);
    }

    function fund(uint256 id) external payable {
        Escrow storage e = escrows[id];
        require(e.state == State.Created, "not created");
        require(msg.sender == e.client, "only client");
        require(msg.value > 0, "zero value");
        e.amount = msg.value;
        e.state = State.Funded;
        emit Funded(id, msg.value);
    }

    function approve(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Funded, "not funded");
        uint8 bit;
        if (msg.sender == e.client) bit = 0;
        else if (msg.sender == e.freelancer) bit = 1;
        else if (msg.sender == e.arbiter) bit = 2;
        else revert NotParty();
        if ((e.approvals >> bit) & 1 == 1) revert AlreadyApproved();
        e.approvals |= uint8(1 << bit);
        emit Approved(id, msg.sender, e.approvals);
    }

    function release(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Funded, "not funded");
        // The release decision is the circuit's, not this contract's.
        guardian.requireApproved(e.approvals);
        e.state = State.Released;
        uint256 fee = (e.amount * FEE_BPS) / BPS_DENOMINATOR;
        uint256 net = e.amount - fee;
        (bool okF, ) = e.freelancer.call{value: net}("");
        require(okF, "freelancer payout failed");
        if (fee > 0) {
            (bool okFee, ) = feeRecipient.call{value: fee}("");
            require(okFee, "fee payout failed");
        }
        emit Released(id, net, fee);
    }

    function refund(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Funded, "not funded");
        require(msg.sender == e.client, "only client");
        if (block.timestamp < e.deadline) revert DeadlineNotReached();
        e.state = State.Refunded;
        (bool ok, ) = e.client.call{value: e.amount}("");
        require(ok, "refund failed");
        emit Refunded(id);
    }
}
