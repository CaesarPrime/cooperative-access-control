const { expect } = require("chai");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { fixture, expectRejected, ethers } = require("./helpers");
const { validateAddress, validateDid, validateText } = require("../server/validate");

describe("Security tests", function () {
  describe("Credential forgery", function () {
    it("a Member cannot issue a credential to itself", async function () {
      const f = await loadFixture(fixture);
      await expectRejected(
        f.credentials.connect(f.alice).issueCredential(f.alice.address, f.expiry),
        "CredentialRegistry: executive only"
      );
    });

    it("a credential cannot be issued to an unregistered account", async function () {
      const f = await loadFixture(fixture);
      await expectRejected(
        f.credentials.connect(f.exec).issueCredential(f.outsider.address, f.expiry),
        "CredentialRegistry: holder not an active member"
      );
      expect(await f.credentials.verifyCredential(f.outsider.address)).to.equal(false);
    });

    it("a credential issued to one wallet does not verify for another wallet", async function () {
      const f = await loadFixture(fixture);
      expect(await f.credentials.verifyCredential(f.alice.address)).to.equal(true);
      expect(await f.credentials.verifyCredential(f.carol.address)).to.equal(false);
    });

    it("a deactivated member's credential stops verifying", async function () {
      const f = await loadFixture(fixture);
      await f.identity.connect(f.exec).deactivateMember(f.alice.address);
      expect(await f.credentials.verifyCredential(f.alice.address)).to.equal(false);
    });
  });

  describe("Input injection", function () {
    const payloads = [
      "'; DROP TABLE members; --",
      "1' OR '1'='1",
      "Robert'); DROP TABLE students;--",
      "<script>alert(1)</script>",
      "${7*7}",
      "../../etc/passwd",
    ];

    it("rejects malformed wallet addresses and injection payloads", function () {
      for (const bad of ["0x123", "not-an-address", 12345, null, undefined, ...payloads]) {
        expect(() => validateAddress(bad), String(bad)).to.throw("Invalid address");
      }
      const good = ethers.Wallet.createRandom().address;
      expect(validateAddress(good.toLowerCase())).to.equal(good);
    });

    it("rejects DIDs that contain injection payloads", function () {
      for (const bad of payloads) {
        expect(() => validateDid("did:coop:" + bad), bad).to.throw("Invalid DID");
        expect(() => validateDid(bad), bad).to.throw("Invalid DID");
      }
      expect(validateDid("did:coop:alice")).to.equal("did:coop:alice");
    });

    it("rejects text fields that contain injection payloads", function () {
      for (const bad of payloads) {
        expect(() => validateText(bad), bad).to.throw("Invalid text");
      }
      expect(() => validateText("")).to.throw("Invalid text");
      expect(() => validateText("a".repeat(121))).to.throw("Invalid text");
    });

    it("accepts normal election and meeting titles", function () {
      expect(validateText("Annual General Meeting 2027")).to.equal("Annual General Meeting 2027");
      expect(validateText("Chairperson (2027) election")).to.equal("Chairperson (2027) election");
      expect(validateText("Members' welfare - Q1")).to.equal("Members' welfare - Q1");
    });
  });
});
