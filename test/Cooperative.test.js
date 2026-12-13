const { expect } = require("chai");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { fixture, Role, DAY, ethers, time } = require("./helpers");

describe("Cooperative access control contracts", function () {
  describe("Identity and credentials", function () {
    it("T01 registers a member with a valid DID", async function () {
      const f = await loadFixture(fixture);
      await f.identity.connect(f.carol).registerMember("did:coop:carol", ethers.id("profile:carol"));
      const m = await f.identity.getMember(f.carol.address);
      expect(m.did).to.equal("did:coop:carol");
      expect(await f.identity.isActive(f.carol.address)).to.equal(true);
    });

    it("T02 rejects a DID that already exists", async function () {
      const f = await loadFixture(fixture);
      await expect(
        f.identity.connect(f.carol).registerMember("did:coop:alice", ethers.id("x"))
      ).to.be.revertedWith("IdentityRegistry: DID already registered");
    });

    it("T03 lets an Executive Officer issue a verifiable credential", async function () {
      const f = await loadFixture(fixture);
      await f.identity.connect(f.carol).registerMember("did:coop:carol", ethers.id("profile:carol"));
      expect(await f.credentials.verifyCredential(f.carol.address)).to.equal(false);
      await f.credentials.connect(f.exec).issueCredential(f.carol.address, f.expiry);
      expect(await f.credentials.verifyCredential(f.carol.address)).to.equal(true);
    });

    it("T04 rejects credential issuance by a Member", async function () {
      const f = await loadFixture(fixture);
      await expect(
        f.credentials.connect(f.alice).issueCredential(f.bob.address, f.expiry)
      ).to.be.revertedWith("CredentialRegistry: executive only");
    });

    it("T07 treats an expired credential as invalid", async function () {
      const f = await loadFixture(fixture);
      await time.increase(366 * DAY);
      expect(await f.credentials.verifyCredential(f.alice.address)).to.equal(false);
    });

    it("T18 denies access after a credential is revoked", async function () {
      const f = await loadFixture(fixture);
      const id = await f.credentials.latestCredentialId(f.alice.address);
      await f.credentials.connect(f.exec).revokeCredential(id);
      expect(await f.credentials.verifyCredential(f.alice.address)).to.equal(false);
      const start = (await time.latest()) + 100;
      await f.voting.connect(f.exec).createElection("Revoke test", start, start + DAY);
      await f.voting.connect(f.exec).addCandidate(0, "A");
      await time.increaseTo(start + 10);
      await expect(f.voting.connect(f.alice).castVote(0, 0)).to.be.revertedWith("Voting: invalid credential");
    });
  });

  describe("Role-based access", function () {
    it("T10 denies a Member calling an Executive Officer function", async function () {
      const f = await loadFixture(fixture);
      const start = (await time.latest()) + 100;
      await expect(
        f.voting.connect(f.alice).createElection("Illegal", start, start + DAY)
      ).to.be.revertedWith("Voting: executive only");
    });

    it("rejects role escalation by a Member", async function () {
      const f = await loadFixture(fixture);
      await expect(
        f.access.connect(f.alice).assignRole(f.alice.address, Role.Executive)
      ).to.be.revertedWith("AccessManager: executive only");
    });
  });

  describe("Voting", function () {
    async function electionFixture() {
      const f = await fixture();
      const start = (await time.latest()) + 100;
      const end = start + DAY;
      await f.voting.connect(f.exec).createElection("Chairperson 2027", start, end);
      await f.voting.connect(f.exec).addCandidate(0, "Candidate One");
      await f.voting.connect(f.exec).addCandidate(0, "Candidate Two");
      return { ...f, start, end };
    }

    it("T11 records a vote in an open election", async function () {
      const f = await loadFixture(electionFixture);
      await time.increaseTo(f.start + 10);
      await f.voting.connect(f.alice).castVote(0, 1);
      expect(await f.voting.hasVoted(0, f.alice.address)).to.equal(true);
      await time.increaseTo(f.end + 10);
      await f.voting.connect(f.exec).closeElection(0);
      const [names, votes] = await f.voting.getResult(0);
      expect(names[1]).to.equal("Candidate Two");
      expect(votes[1]).to.equal(1n);
      expect(votes[0]).to.equal(0n);
    });

    it("T12 rejects a second vote in the same election", async function () {
      const f = await loadFixture(electionFixture);
      await time.increaseTo(f.start + 10);
      await f.voting.connect(f.alice).castVote(0, 0);
      await expect(f.voting.connect(f.alice).castVote(0, 1)).to.be.revertedWith("Voting: already voted");
    });

    it("T13 rejects a vote after the election closes", async function () {
      const f = await loadFixture(electionFixture);
      await time.increaseTo(f.end + 10);
      await expect(f.voting.connect(f.alice).castVote(0, 0)).to.be.revertedWith("Voting: election not open");
    });

    it("rejects a vote before the election opens", async function () {
      const f = await loadFixture(electionFixture);
      await expect(f.voting.connect(f.alice).castVote(0, 0)).to.be.revertedWith("Voting: election not open");
    });

    it("rejects a vote from an Auditor and from an unregistered account", async function () {
      const f = await loadFixture(electionFixture);
      await time.increaseTo(f.start + 10);
      await expect(f.voting.connect(f.auditor).castVote(0, 0)).to.be.revertedWith("Voting: role not allowed to vote");
      await expect(f.voting.connect(f.outsider).castVote(0, 0)).to.be.revertedWith("Voting: role not allowed to vote");
    });

    it("hides the result until the election is closed", async function () {
      const f = await loadFixture(electionFixture);
      await expect(f.voting.getResult(0)).to.be.revertedWith("Voting: result not available");
    });
  });

  describe("Attendance", function () {
    async function meetingFixture() {
      const f = await fixture();
      const start = (await time.latest()) + 100;
      const end = start + 3600;
      await f.attendance.connect(f.exec).createMeeting("Annual General Meeting", start, end);
      return { ...f, start, end };
    }

    it("T14 records attendance for an open meeting", async function () {
      const f = await loadFixture(meetingFixture);
      await time.increaseTo(f.start + 10);
      await f.attendance.connect(f.alice).markAttendance(0);
      expect(await f.attendance.hasAttended(0, f.alice.address)).to.equal(true);
      expect((await f.attendance.getMeeting(0)).attendees).to.equal(1n);
    });

    it("T15 rejects a second attendance record for the same meeting", async function () {
      const f = await loadFixture(meetingFixture);
      await time.increaseTo(f.start + 10);
      await f.attendance.connect(f.alice).markAttendance(0);
      await expect(f.attendance.connect(f.alice).markAttendance(0)).to.be.revertedWith("Attendance: already marked");
    });

    it("rejects attendance outside the meeting window", async function () {
      const f = await loadFixture(meetingFixture);
      await expect(f.attendance.connect(f.alice).markAttendance(0)).to.be.revertedWith("Attendance: meeting not open");
    });
  });

  describe("Audit log", function () {
    it("T16 lets an Auditor read the log", async function () {
      const f = await loadFixture(fixture);
      const count = await f.audit.logCount();
      expect(count > 0n).to.equal(true);
      const logs = await f.audit.connect(f.auditor).getLogs(0, 100);
      expect(logs.length).to.equal(Number(count));
      expect(logs[0].action).to.equal("MEMBER_REGISTERED");
    });

    it("denies log access to a Member", async function () {
      const f = await loadFixture(fixture);
      await expect(f.audit.connect(f.alice).getLogs(0, 10)).to.be.revertedWith("AuditLog: auditor or executive only");
    });

    it("T17 rejects any attempt by an Auditor to write or change a log entry", async function () {
      const f = await loadFixture(fixture);
      await expect(
        f.audit.connect(f.auditor).logAction(f.auditor.address, "FORGED", 0)
      ).to.be.revertedWith("AuditLog: caller not authorised");
      await expect(
        f.audit.connect(f.exec).logAction(f.exec.address, "FORGED", 0)
      ).to.be.revertedWith("AuditLog: caller not authorised");
    });

    it("records revocation in the log", async function () {
      const f = await loadFixture(fixture);
      const before = await f.audit.logCount();
      await f.credentials.connect(f.exec).revokeCredential(0);
      expect(await f.audit.logCount()).to.equal(before + 1n);
      const logs = await f.audit.connect(f.auditor).getLogs(before, 1);
      expect(logs[0].action).to.equal("CREDENTIAL_REVOKED");
    });
  });
});
