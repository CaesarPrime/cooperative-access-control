// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessManager.sol";
import "./IdentityRegistry.sol";

/// @title CredentialRegistry
/// @notice Issues, revokes and verifies membership credentials.
contract CredentialRegistry {
    struct Credential {
        address holder;
        address issuer;
        uint64 issuedAt;
        uint64 expiresAt;
        bool revoked;
    }

    AccessManager public immutable access;
    IdentityRegistry public immutable identity;
    IAuditLog public immutable audit;

    Credential[] private credentials;
    mapping(address => uint256) private latest; // credentialId + 1 (0 means none)

    event CredentialIssued(uint256 indexed credentialId, address indexed holder, uint64 expiresAt);
    event CredentialRevoked(uint256 indexed credentialId, address indexed by);

    constructor(address accessManager, address identityRegistry, address auditLog) {
        access = AccessManager(accessManager);
        identity = IdentityRegistry(identityRegistry);
        audit = IAuditLog(auditLog);
    }

    modifier onlyExecutive() {
        require(access.roleOf(msg.sender) == AccessManager.Role.Executive, "CredentialRegistry: executive only");
        _;
    }

    function issueCredential(address holder, uint64 expiresAt) external onlyExecutive returns (uint256 id) {
        require(identity.isActive(holder), "CredentialRegistry: holder not an active member");
        require(expiresAt > block.timestamp, "CredentialRegistry: expiry in the past");
        id = credentials.length;
        credentials.push(Credential(holder, msg.sender, uint64(block.timestamp), expiresAt, false));
        latest[holder] = id + 1;
        emit CredentialIssued(id, holder, expiresAt);
        audit.logAction(msg.sender, "CREDENTIAL_ISSUED", id);
    }

    function revokeCredential(uint256 id) external onlyExecutive {
        require(id < credentials.length, "CredentialRegistry: unknown credential");
        require(!credentials[id].revoked, "CredentialRegistry: already revoked");
        credentials[id].revoked = true;
        emit CredentialRevoked(id, msg.sender);
        audit.logAction(msg.sender, "CREDENTIAL_REVOKED", id);
    }

    /// @notice True if the holder's latest credential is unrevoked, unexpired and the member is active.
    function verifyCredential(address holder) external view returns (bool) {
        uint256 l = latest[holder];
        if (l == 0) return false;
        Credential storage c = credentials[l - 1];
        return !c.revoked && c.expiresAt > block.timestamp && identity.isActive(holder);
    }

    function latestCredentialId(address holder) external view returns (uint256) {
        require(latest[holder] != 0, "CredentialRegistry: no credential");
        return latest[holder] - 1;
    }

    function getCredential(uint256 id) external view returns (Credential memory) {
        require(id < credentials.length, "CredentialRegistry: unknown credential");
        return credentials[id];
    }
}
