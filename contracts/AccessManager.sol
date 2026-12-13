// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAuditLog {
    function logAction(address actor, string calldata action, uint256 targetId) external;
}

/// @title AccessManager
/// @notice Role-based access control for the cooperative society.
contract AccessManager {
    enum Role { None, Member, Executive, Auditor }

    address public owner;
    IAuditLog public audit;
    mapping(address => Role) private roles;

    event RoleAssigned(address indexed account, Role role, address indexed by);

    modifier onlyExecutive() {
        require(roles[msg.sender] == Role.Executive, "AccessManager: executive only");
        _;
    }

    constructor() {
        owner = msg.sender;
        roles[msg.sender] = Role.Executive;
        emit RoleAssigned(msg.sender, Role.Executive, msg.sender);
    }

    function setAuditLog(address auditLog) external {
        require(msg.sender == owner, "AccessManager: owner only");
        require(address(audit) == address(0), "AccessManager: audit log already set");
        require(auditLog != address(0), "AccessManager: zero address");
        audit = IAuditLog(auditLog);
    }

    function assignRole(address account, Role role) external onlyExecutive {
        require(account != address(0), "AccessManager: zero address");
        require(account != msg.sender, "AccessManager: cannot change own role");
        roles[account] = role;
        emit RoleAssigned(account, role, msg.sender);
        if (address(audit) != address(0)) {
            audit.logAction(msg.sender, "ROLE_ASSIGNED", uint256(uint160(account)));
        }
    }

    function roleOf(address account) external view returns (Role) {
        return roles[account];
    }

    /// @notice True if the account holds exactly the given role.
    function checkAccess(address account, Role role) external view returns (bool) {
        return roles[account] == role && role != Role.None;
    }
}
