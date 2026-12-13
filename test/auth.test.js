const { expect } = require("chai");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { fixture, expectRejected } = require("./helpers");
const { AuthService } = require("../server/auth");

async function setup() {
  const f = await fixture();
  const auth = new AuthService({ credentials: f.credentials, access: f.access });
  return { ...f, auth };
}

describe("Server authentication (challenge-signature)", function () {
  it("T05 authenticates with a valid DID credential and signature", async function () {
    const f = await loadFixture(setup);
    const challenge = f.auth.createChallenge(f.alice.address);
    const signature = await f.alice.signMessage(challenge);
    const session = await f.auth.login(f.alice.address, signature);
    expect(session.role).to.equal("Member");
    expect(session.address).to.equal(f.alice.address);
  });

  it("T06 denies access with a revoked credential", async function () {
    const f = await loadFixture(setup);
    await f.credentials.connect(f.exec).revokeCredential(await f.credentials.latestCredentialId(f.bob.address));
    const challenge = f.auth.createChallenge(f.bob.address);
    const signature = await f.bob.signMessage(challenge);
    await expectRejected(f.auth.login(f.bob.address, signature), "Credential invalid, expired or revoked");
  });

  it("T08 denies access with an invalid signature", async function () {
    const f = await loadFixture(setup);
    const challenge = f.auth.createChallenge(f.alice.address);
    const forged = await f.bob.signMessage(challenge); // signed by another wallet
    await expectRejected(f.auth.login(f.alice.address, forged), "Invalid signature");
  });

  it("T09 rejects reuse of a previously signed challenge", async function () {
    const f = await loadFixture(setup);
    const challenge = f.auth.createChallenge(f.alice.address);
    const signature = await f.alice.signMessage(challenge);
    await f.auth.login(f.alice.address, signature);
    await expectRejected(f.auth.login(f.alice.address, signature), "No active challenge");
  });

  it("rejects an expired challenge", async function () {
    const f = await loadFixture(setup);
    let clock = Date.now();
    const auth = new AuthService({ credentials: f.credentials, access: f.access, ttlMs: 1000, now: () => clock });
    const challenge = auth.createChallenge(f.alice.address);
    const signature = await f.alice.signMessage(challenge);
    clock += 5000;
    await expectRejected(auth.login(f.alice.address, signature), "Challenge expired");
  });

  it("rejects an account with no registration or credential", async function () {
    const f = await loadFixture(setup);
    const challenge = f.auth.createChallenge(f.outsider.address);
    const signature = await f.outsider.signMessage(challenge);
    await expectRejected(f.auth.login(f.outsider.address, signature), "Credential invalid, expired or revoked");
  });
});
