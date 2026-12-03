// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./TapeLockGuardian.sol";

/// @title TapeLockEscrow — M2
/// @notice Milestone escrow on X Layer. Funds release only when the
/// TapeOut 2-of-3 approval circuit outputs 1 (see
/// circuits/2of3-majority.md). 1% fee on release.
/// @dev Native OKB only in v1 (USDT on X Layer is a stretch).
/// Amount-neutral: any escrow value works, including the approved
/// 0.01 OKB demo nominal — the amount is never a contract constant.
/// Release is callable by anyone once the circuit approves; the
/// circuit, not the caller, decides. State is set before any payout
/// (checks-effects-interactions) plus a reentrancy guard, so a
/// double-release / double-spend is impossible.
contract TapeLockEscrow {
    error NotParty();
    error AlreadyApproved();
    error InvalidParty();
    error DuplicateParty();
    error DeadlineInPast();
    error NotFunded();
    error NotCreated();
    error ZeroValue();
    error OnlyClient();
    error DeadlineNotReached();
    error Reentrancy();
    error PayoutFailed();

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

    bool private _locked;

    event EscrowCreated(uint256 indexed id, address indexed client, address indexed freelancer, uint256 amount);
    event Funded(uint256 indexed id, uint256 amount);
    event Approved(uint256 indexed id, address indexed party, uint8 approvals);
    event Released(uint256 indexed id, uint256 netAmount, uint256 fee);
    event Refunded(uint256 indexed id);

    modifier nonReentrant() {
        if (_locked) revert Reentrancy();
        _locked = true;
        _;
        _locked = false;
    }

    constructor(address _guardian, address _feeRecipient) {
        require(_guardian != address(0), "zero guardian");
        require(_feeRecipient != address(0), "zero fee recipient");
        guardian = TapeLockGuardian(_guardian);
        feeRecipient = _feeRecipient;
    }

    /// @notice Creates an escrow record. The client is the caller.
    /// @dev The three parties must be three distinct non-zero
    /// addresses — otherwise one party would control two circuit bits.
    /// The deadline must be in the future.
    function createEscrow(address freelancer, address arbiter, uint256 deadline, string calldata title)
        external
        returns (uint256 id)
    {
        if (freelancer == address(0) || arbiter == address(0)) revert InvalidParty();
        if (freelancer == arbiter || freelancer == msg.sender || arbiter == msg.sender) revert DuplicateParty();
        if (deadline <= block.timestamp) revert DeadlineInPast();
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

    /// @notice Funds the escrow with native OKB (msg.value). Client only.
    function fund(uint256 id) external payable {
        Escrow storage e = escrows[id];
        if (e.state != State.Created) revert NotCreated();
        if (msg.sender != e.client) revert OnlyClient();
        if (msg.value == 0) revert ZeroValue();
        e.amount = msg.value;
        e.state = State.Funded;
        emit Funded(id, msg.value);
    }

    /// @notice Records one approval bit from the calling party.
    /// Each party can approve at most once.
    function approve(uint256 id) external {
        Escrow storage e = escrows[id];
        if (e.state != State.Funded) revert NotFunded();
        uint8 bit;
        if (msg.sender == e.client) bit = 0;
        else if (msg.sender == e.freelancer) bit = 1;
        else if (msg.sender == e.arbiter) bit = 2;
        else revert NotParty();
        if (((e.approvals >> bit) & 1) == 1) revert AlreadyApproved();
        e.approvals |= uint8(1 << bit);
        emit Approved(id, msg.sender, e.approvals);
    }

    /// @notice Releases the escrow if the circuit approves the bits.
    /// Anyone may call it; the circuit decides. Reverts with
    /// CircuitApprovalRejected(bits) when fewer than 2 approve —
    /// no funds move in that case.
    function release(uint256 id) external nonReentrant {
        Escrow storage e = escrows[id];
        if (e.state != State.Funded) revert NotFunded();
        // The release decision is the circuit's, not this contract's.
        guardian.requireApproved(e.approvals);
        e.state = State.Released;
        uint256 fee = (e.amount * FEE_BPS) / BPS_DENOMINATOR;
        uint256 net = e.amount - fee;
        (bool okF,) = e.freelancer.call{value: net}("");
        if (!okF) revert PayoutFailed();
        if (fee > 0) {
            (bool okFee,) = feeRecipient.call{value: fee}("");
            if (!okFee) revert PayoutFailed();
        }
        emit Released(id, net, fee);
    }

    /// @notice Refunds the client in full after the deadline passes
    /// unreleased. Client only.
    function refund(uint256 id) external nonReentrant {
        Escrow storage e = escrows[id];
        if (e.state != State.Funded) revert NotFunded();
        if (msg.sender != e.client) revert OnlyClient();
        if (block.timestamp < e.deadline) revert DeadlineNotReached();
        e.state = State.Refunded;
        (bool ok,) = e.client.call{value: e.amount}("");
        if (!ok) revert PayoutFailed();
        emit Refunded(id);
    }
}
