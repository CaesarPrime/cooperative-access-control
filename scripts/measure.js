// Collects the figures for Tables 4.7 and 4.8 (latency, throughput, gas).
// Run: npx hardhat run scripts/measure.js            (in-process test network)
//      npx hardhat run scripts/measure.js --network besu
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;
const { deployAll } = require("./lib/deploy");
const { AuthService } = require("../server/auth");

const USER_COUNTS = [10, 50, 100];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const now = () => Number(process.hrtime.bigint()) / 1e6; // milliseconds

async function chainTime() {
  return (await ethers.provider.getBlock("latest")).timestamp;
}
async function waitUntilChainTime(t) {
  if (hre.network.name === "hardhat") {
    const { time } = require("@nomicfoundation/hardhat-network-helpers");
    await time.increaseTo(t);
  } else {
    while ((await chainTime()) < t) await sleep(1000);
  }
}

async function gasOnce() {
  const [exec, user] = await ethers.getSigners();
  const c = await deployAll(ethers);
  const expiry = (await chainTime()) + 86400 * 365;
  const g = {};
  const gas = async (name, txPromise) => {
    g[name] = Number((await (await txPromise).wait()).gasUsed);
  };
  const wallet = ethers.Wallet.createRandom().connect(ethers.provider);
  await (await exec.sendTransaction({ to: wallet.address, value: ethers.parseEther("1") })).wait();

  await gas("registerMember", c.identity.connect(wallet).registerMember("did:coop:gas", ethers.id("gas")));
  await gas("assignRole", c.access.assignRole(wallet.address, 1));
  await gas("issueCredential", c.credentials.issueCredential(wallet.address, expiry));
    const start = (await chainTime()) + 30;
  await gas("createElection", c.voting.createElection("Gas test", start, start + 3600));
  await gas("addCandidate", c.voting.addCandidate(0, "A"));
  await gas("createMeeting", c.attendance.createMeeting("Gas meeting", start, start + 3600));
  await waitUntilChainTime(start + 1);
  await gas("castVote", c.voting.connect(wallet).castVote(0, 0));
  await gas("markAttendance", c.attendance.connect(wallet).markAttendance(0));
  await gas("revokeCredential", c.credentials.revokeCredential(0));
  await (await c.audit.authorise(exec.address)).wait();
  await gas("logAction", c.audit.logAction(exec.address, "GAS_TEST", 0));
  return g;
}

async function runLoad(n) {
  const [exec] = await ethers.getSigners();
  const c = await deployAll(ethers);
  const expiry = (await chainTime()) + 86400 * 365;
  const wallets = [];
  for (let i = 0; i < n; i++) wallets.push(ethers.Wallet.createRandom().connect(ethers.provider));

  // Setup (not timed): fund, register, approve, issue credentials.
  for (const w of wallets) {
    try {
      await (await exec.sendTransaction({ to: w.address, value: ethers.parseEther("0.1") })).wait();
    } catch (e) {
      /* zero-gas-price networks may not need funded wallets */
    }
  }
  for (let i = 0; i < n; i++) {
    const w = wallets[i];
    await (await c.identity.connect(w).registerMember(`did:coop:load${n}-${i}`, ethers.id(String(i)))).wait();
    await (await c.access.assignRole(w.address, 1)).wait();
    await (await c.credentials.issueCredential(w.address, expiry)).wait();
  }
    const start = (await chainTime()) + 30;
  await (await c.voting.createElection("Load test", start, start + 7200)).wait();
  await (await c.voting.addCandidate(0, "A")).wait();
  await (await c.voting.addCandidate(0, "B")).wait();
  await waitUntilChainTime(start + 1);

  // 1. Authentication latency (challenge, signature, credential and role checks).
  const auth = new AuthService({ credentials: c.credentials, access: c.access });
  const authTimes = [];
  for (const w of wallets) {
    const t0 = now();
    const challenge = auth.createChallenge(w.address);
    const sig = await w.signMessage(challenge);
    await auth.login(w.address, sig);
    authTimes.push(now() - t0);
  }

  // 2. Credential verification latency (read call).
  const verifyTimes = [];
  for (const w of wallets) {
    const t0 = now();
    await c.credentials.verifyCredential(w.address);
    verifyTimes.push(now() - t0);
  }

  // 3. Vote latency and throughput: all users vote at the same time.
  const tStart = now();
  const voteTimes = await Promise.all(
    wallets.map(async (w, i) => {
      const t0 = now();
      const tx = await c.voting.connect(w).castVote(0, i % 2);
      await tx.wait();
      return now() - t0;
    })
  );
  const total = now() - tStart;

  return {
    users: n,
    authLatencyMs: mean(authTimes),
    verifyLatencyMs: mean(verifyTimes),
    voteLatencyMs: mean(voteTimes),
    throughputTps: n / (total / 1000),
  };
}

async function main() {
  console.log("Network:", hre.network.name);

  // Retry when the connection to the node drops (long runs on a shared machine).
  const provider = hre.network.provider;
  const originalRequest = provider.request.bind(provider);
  provider.request = async (args) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await originalRequest(args);
      } catch (e) {
        const text = String(e && e.message) + String(e && e.cause);
        if (attempt < 5 && /fetch failed|socket|ECONNRESET|UND_ERR|other side closed/i.test(text)) {
          await sleep(2000);
          continue;
        }
        throw e;
      }
    }
  };
  const gas = await gasOnce();
  console.log("\nGas used by contract function (Table 4.8)");
  console.table(gas);

  const load = [];
  for (const n of USER_COUNTS) {
    console.log(`Running load test with ${n} users...`);
    load.push(await runLoad(n));
    fs.mkdirSync(path.join(__dirname, "..", "results"), { recursive: true });
    fs.writeFileSync(
      path.join(__dirname, "..", "results", `partial-${hre.network.name}.json`),
      JSON.stringify({ gas, load }, null, 2)
    );
  }
  console.log("\nPerformance results (Table 4.7)");
  console.table(
    load.map((r) => ({
      users: r.users,
      "auth latency (ms)": r.authLatencyMs.toFixed(1),
      "verify latency (ms)": r.verifyLatencyMs.toFixed(1),
      "vote latency (ms)": r.voteLatencyMs.toFixed(1),
      "throughput (tx/s)": r.throughputTps.toFixed(2),
    }))
  );

  const dir = path.join(__dirname, "..", "results");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `measurements-${hre.network.name}.json`);
  fs.writeFileSync(file, JSON.stringify({ network: hre.network.name, date: new Date().toISOString(), gas, load }, null, 2));
  console.log("Saved to", file);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
