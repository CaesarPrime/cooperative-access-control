// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessManager.sol";
import "./CredentialRegistry.sol";

/// @title Voting
/// @notice Elections open only to members holding a valid credential; one vote per member.
contract Voting {
    struct Election {
        string title;
        uint64 start;
        uint64 end;
        bool closed;
        uint256 candidateCount;
        bool exists;
    }

    AccessManager public immutable access;
    CredentialRegistry public immutable credentials;
    IAuditLog public immutable audit;

    uint256 public electionCount;
    mapping(uint256 => Election) private elections;
    mapping(uint256 => mapping(uint256 => string)) private candidateName;
    mapping(uint256 => mapping(uint256 => uint256)) private tally;
    mapping(uint256 => mapping(address => bool)) private voted;

    event ElectionCreated(uint256 indexed electionId, string title, uint64 start, uint64 end);
    event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, string name);
    event VoteCast(uint256 indexed electionId, bytes32 voterHash);
    event ElectionClosed(uint256 indexed electionId);

    constructor(address accessManager, address credentialRegistry, address auditLog) {
        access = AccessManager(accessManager);
        credentials = CredentialRegistry(credentialRegistry);
        audit = IAuditLog(auditLog);
    }

    modifier onlyExecutive() {
        require(access.roleOf(msg.sender) == AccessManager.Role.Executive, "Voting: executive only");
        _;
    }

    modifier onlyVerifiedVoter() {
        AccessManager.Role r = access.roleOf(msg.sender);
        require(r == AccessManager.Role.Member || r == AccessManager.Role.Executive, "Voting: role not allowed to vote");
        require(credentials.verifyCredential(msg.sender), "Voting: invalid credential");
        _;
    }

    function createElection(string calldata title, uint64 start, uint64 end) external onlyExecutive returns (uint256 id) {
        require(end > start && end > block.timestamp, "Voting: invalid period");
        id = electionCount++;
        elections[id] = Election(title, start, end, false, 0, true);
        emit ElectionCreated(id, title, start, end);
        audit.logAction(msg.sender, "ELECTION_CREATED", id);
    }

    function addCandidate(uint256 electionId, string calldata name) external onlyExecutive returns (uint256 candidateId) {
        Election storage e = elections[electionId];
        require(e.exists, "Voting: unknown election");
        require(block.timestamp < e.start, "Voting: election already started");
        candidateId = e.candidateCount++;
        candidateName[electionId][candidateId] = name;
        emit CandidateAdded(electionId, candidateId, name);
        audit.logAction(msg.sender, "CANDIDATE_ADDED", electionId);
    }

    function castVote(uint256 electionId, uint256 candidateId) external onlyVerifiedVoter {
        Election storage e = elections[electionId];
        require(e.exists, "Voting: unknown election");
        require(!e.closed, "Voting: election closed");
        require(block.timestamp >= e.start && block.timestamp <= e.end, "Voting: election not open");
        require(candidateId < e.candidateCount, "Voting: unknown candidate");
        require(!voted[electionId][msg.sender], "Voting: already voted");
        voted[electionId][msg.sender] = true;
        tally[electionId][candidateId] += 1;
        emit VoteCast(electionId, keccak256(abi.encodePacked(electionId, msg.sender)));
        audit.logAction(msg.sender, "VOTE_CAST", electionId);
    }

    function closeElection(uint256 electionId) external onlyExecutive {
        Election storage e = elections[electionId];
        require(e.exists, "Voting: unknown election");
        require(!e.closed, "Voting: election closed");
        require(block.timestamp > e.end, "Voting: election still open");
        e.closed = true;
        emit ElectionClosed(electionId);
        audit.logAction(msg.sender, "ELECTION_CLOSED", electionId);
    }

    function hasVoted(uint256 electionId, address voter) external view returns (bool) {
        return voted[electionId][voter];
    }

    function getElection(uint256 electionId) external view returns (Election memory) {
        require(elections[electionId].exists, "Voting: unknown election");
        return elections[electionId];
    }

    function getResult(uint256 electionId) external view returns (string[] memory names, uint256[] memory votes) {
        Election storage e = elections[electionId];
        require(e.exists, "Voting: unknown election");
        require(e.closed, "Voting: result not available");
        names = new string[](e.candidateCount);
        votes = new uint256[](e.candidateCount);
        for (uint256 i = 0; i < e.candidateCount; i++) {
            names[i] = candidateName[electionId][i];
            votes[i] = tally[electionId][i];
        }
    }
}
