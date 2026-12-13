// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessManager.sol";

/// @title IdentityRegistry
/// @notice Binds each member's DID to a wallet address. Personal data stays off-chain;
///         only a hash of the profile is stored.
contract IdentityRegistry {
    struct Member {
        string did;
        bytes32 profileHash;
        uint64 registeredAt;
        bool active;
        bool exists;
    }

    AccessManager public immutable access;
    IAuditLog public immutable audit;
    mapping(address => Member) private members;
    mapping(bytes32 => bool) private didTaken;
    address[] private memberList;

    event MemberRegistered(address indexed wallet, string did, bytes32 profileHash);
    event MemberDeactivated(address indexed wallet, address indexed by);

    constructor(address accessManager, address auditLog) {
        access = AccessManager(accessManager);
        audit = IAuditLog(auditLog);
    }

    function registerMember(string calldata did, bytes32 profileHash) external {
        require(bytes(did).length > 0 && bytes(did).length <= 128, "IdentityRegistry: invalid DID");
        require(!members[msg.sender].exists, "IdentityRegistry: wallet already registered");
        bytes32 h = keccak256(bytes(did));
        require(!didTaken[h], "IdentityRegistry: DID already registered");
        didTaken[h] = true;
        members[msg.sender] = Member(did, profileHash, uint64(block.timestamp), true, true);
        memberList.push(msg.sender);
        emit MemberRegistered(msg.sender, did, profileHash);
        audit.logAction(msg.sender, "MEMBER_REGISTERED", uint256(uint160(msg.sender)));
    }

    function deactivateMember(address wallet) external {
        require(access.roleOf(msg.sender) == AccessManager.Role.Executive, "IdentityRegistry: executive only");
        require(members[wallet].exists, "IdentityRegistry: unknown member");
        members[wallet].active = false;
        emit MemberDeactivated(wallet, msg.sender);
        audit.logAction(msg.sender, "MEMBER_DEACTIVATED", uint256(uint160(wallet)));
    }

    function isActive(address wallet) external view returns (bool) {
        return members[wallet].exists && members[wallet].active;
    }

    function getMember(address wallet) external view returns (Member memory) {
        require(members[wallet].exists, "IdentityRegistry: unknown member");
        return members[wallet];
    }

    function memberCount() external view returns (uint256) {
        return memberList.length;
    }
}
