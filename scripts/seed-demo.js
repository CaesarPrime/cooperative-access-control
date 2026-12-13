// Deploys the contracts to a running node and creates demo data for the screenshots.
// Run: npx hardhat run scripts/seed-demo.js --network localhost
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;
const { deployAll, addressBook } = require("./lib/deploy");
const { profileHash } = require("../server/profile");

async function main() {
  const [exec, alice, bob, auditor] = await ethers.getSigners();
  const c = await deployAll(ethers);
  const latest = async () => (await ethers.provider.getBlock("latest")).timestamp;
  const expiry = (await latest()) + 365 * 86400;
  const profiles = [];

  // role: 1 Member, 3 Auditor, null = keep the role the account already has
  async function onboard(signer, name, email, phone, role) {
    const did = `did:coop:${signer.address.slice(2, 12).toLowerCase()}`;
    const profile = { did, name, email, phone };
    const hash = profileHash(profile);
    await (await c.identity.connect(signer).registerMember(did, hash)).wait();
    if (role !== null) await (await c.access.connect(exec).assignRole(signer.address, role)).wait();
    await (await c.credentials.connect(exec).issueCredential(signer.address, expiry)).wait();
    profiles.push({ address: signer.address.toLowerCase(), ...profile, profileHash: hash });
  }

  await onboard(exec, "Chinedu Okafor", "chinedu@example.com", "+2348011111111", null);
  await onboard(alice, "Amaka Obi", "amaka@example.com", "+2348022222222", 1);
  await onboard(bob, "Tunde Bello", "tunde@example.com", "+2348033333333", 1);
  await onboard(auditor, "Grace Eke", "grace@example.com", "+2348044444444", 3);

  const start = (await latest()) + 60;
  const end = start + 7 * 86400;
  await (await c.voting.createElection("Chairperson 2027 Election", start, end)).wait();
  await (await c.voting.addCandidate(0, "Candidate One")).wait();
  await (await c.voting.addCandidate(0, "Candidate Two")).wait();
  await (await c.attendance.createMeeting("Annual General Meeting 2027", start, end)).wait();

  // Move the chain clock forward so the election and meeting are open.
  await ethers.provider.send("evm_increaseTime", [120]);
  await ethers.provider.send("evm_mine", []);

  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "localhost.json"),
    JSON.stringify({ network: "localhost", contracts: await addressBook(c) }, null, 2)
  );
  fs.writeFileSync(path.join(dir, "demo-profiles.json"), JSON.stringify(profiles, null, 2));
  console.log("Demo data created.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
