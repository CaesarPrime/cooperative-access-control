// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessManager.sol";
import "./CredentialRegistry.sol";

/// @title Attendance
/// @notice Meeting attendance verified by credential and signed transaction.
contract Attendance {
    struct Meeting {
        string title;
        uint64 start;
        uint64 end;
        uint256 attendees;
        bool exists;
    }

    AccessManager public immutable access;
    CredentialRegistry public immutable credentials;
    IAuditLog public immutable audit;

    uint256 public meetingCount;
    mapping(uint256 => Meeting) private meetings;
    mapping(uint256 => mapping(address => uint64)) private attendedAt;

    event MeetingCreated(uint256 indexed meetingId, string title, uint64 start, uint64 end);
    event AttendanceMarked(uint256 indexed meetingId, address indexed member, uint64 timestamp);

    constructor(address accessManager, address credentialRegistry, address auditLog) {
        access = AccessManager(accessManager);
        credentials = CredentialRegistry(credentialRegistry);
        audit = IAuditLog(auditLog);
    }

    function createMeeting(string calldata title, uint64 start, uint64 end) external returns (uint256 id) {
        require(access.roleOf(msg.sender) == AccessManager.Role.Executive, "Attendance: executive only");
        require(end > start && end > block.timestamp, "Attendance: invalid period");
        id = meetingCount++;
        meetings[id] = Meeting(title, start, end, 0, true);
        emit MeetingCreated(id, title, start, end);
        audit.logAction(msg.sender, "MEETING_CREATED", id);
    }

    function markAttendance(uint256 meetingId) external {
        AccessManager.Role r = access.roleOf(msg.sender);
        require(r == AccessManager.Role.Member || r == AccessManager.Role.Executive, "Attendance: role not allowed");
        require(credentials.verifyCredential(msg.sender), "Attendance: invalid credential");
        Meeting storage m = meetings[meetingId];
        require(m.exists, "Attendance: unknown meeting");
        require(block.timestamp >= m.start && block.timestamp <= m.end, "Attendance: meeting not open");
        require(attendedAt[meetingId][msg.sender] == 0, "Attendance: already marked");
        attendedAt[meetingId][msg.sender] = uint64(block.timestamp);
        m.attendees += 1;
        emit AttendanceMarked(meetingId, msg.sender, uint64(block.timestamp));
        audit.logAction(msg.sender, "ATTENDANCE_MARKED", meetingId);
    }

    function hasAttended(uint256 meetingId, address member) external view returns (bool) {
        return attendedAt[meetingId][member] != 0;
    }

    function getMeeting(uint256 meetingId) external view returns (Meeting memory) {
        require(meetings[meetingId].exists, "Attendance: unknown meeting");
        return meetings[meetingId];
    }
}
