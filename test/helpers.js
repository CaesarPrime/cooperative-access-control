const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");
const { deployAll } = require("../scripts/lib/deploy");

const Role = { None: 0, Member: 1, Executive: 2, Auditor: 3 };
const DAY = 24 * 60 * 60;

/** Deploys the system and creates: exec (deployer), alice and bob (active members with credentials),
 *  auditor, and an outsider with no registration. */
async function fixture() {
  const [exec, alice, bob, auditor, outsider, carol] = await ethers.getSigners();
  const c = await deployAll(ethers);
  const now = await time.latest();
  const expiry = now + 365 * DAY;

  async function onboard(signer, did) {
    await c.identity.connect(signer).registerMember(did, ethers.id(`profile:${did}`));
    await c.access.connect(exec).assignRole(signer.address, Role.Member);
    await c.credentials.connect(exec).issueCredential(signer.address, expiry);
  }
  await onboard(alice, "did:coop:alice");
  await onboard(bob, "did:coop:bob");

  await c.identity.connect(auditor).registerMember("did:coop:auditor", ethers.id("profile:auditor"));
  await c.access.connect(exec).assignRole(auditor.address, Role.Auditor);

  return { ...c, exec, alice, bob, auditor, outsider, carol, expiry, onboard };
}

async function expectRejected(promise, text) {
  let error;
  try {
    await promise;
  } catch (e) {
    error = e;
  }
  expect(error, "expected the call to be rejected").to.not.equal(undefined);
  expect(error.message).to.contain(text);
}

module.exports = { fixture, Role, DAY, ethers, time, expectRejected };
