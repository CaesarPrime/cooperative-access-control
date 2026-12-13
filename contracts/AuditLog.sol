// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessManager.sol";

/// @title AuditLog
/// @notice Append-only record of access decisions and administrative actions.
contract AuditLog is IAuditLog {
    struct Entry {
        address actor;
        string action;
        uint256 targetId;
        uint256 timestamp;
    }

    AccessManager public immutable access;
    address public immutable owner;
    mapping(address => bool) public authorised;
    Entry[] private entries;

    event ActionLogged(uint256 indexed logId, address indexed actor, string action, uint256 targetId, uint256 timestamp);
    event WriterAuthorised(address indexed writer);

    constructor(address accessManager) {
        access = AccessManager(accessManager);
        owner = msg.sender;
    }

    function authorise(address writer) external {
        require(msg.sender == owner, "AuditLog: owner only");
        authorised[writer] = true;
        emit WriterAuthorised(writer);
    }

    function logAction(address actor, string calldata action, uint256 targetId) external override {
        require(authorised[msg.sender], "AuditLog: caller not authorised");
        entries.push(Entry(actor, action, targetId, block.timestamp));
        emit ActionLogged(entries.length - 1, actor, action, targetId, block.timestamp);
    }

    function logCount() external view returns (uint256) {
        return entries.length;
    }

    function getLogs(uint256 offset, uint256 limit) external view returns (Entry[] memory page) {
        AccessManager.Role r = access.roleOf(msg.sender);
        require(r == AccessManager.Role.Auditor || r == AccessManager.Role.Executive, "AuditLog: auditor or executive only");
        if (offset >= entries.length) {
            return new Entry[](0);
        }
        uint256 end = offset + limit;
        if (end > entries.length) end = entries.length;
        page = new Entry[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            page[i - offset] = entries[i];
        }
    }
}
