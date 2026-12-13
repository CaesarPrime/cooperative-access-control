require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { ethers } = require("ethers");
const { AuthService, ROLE_NAMES } = require("./auth");
const { validateAddress, validateDid, validateText, validateEmail, validatePhone } = require("./validate");
const { profileHash } = require("./profile");
const { createStore } = require("./store");

const ROOT = path.join(__dirname, "..");
const NAMES = {
  access: "AccessManager",
  audit: "AuditLog",
  identity: "IdentityRegistry",
  credentials: "CredentialRegistry",
  voting: "Voting",
  attendance: "Attendance",
};

function loadAbi(name) {
  const file = path.join(ROOT, "artifacts", "contracts", `${name}.sol`, `${name}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8")).abi;
}

function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const rec = hits.get(req.ip);
    if (!rec || now > rec.reset) {
      hits.set(req.ip, { count: 1, reset: now + windowMs });
      return next();
    }
    rec.count += 1;
    if (rec.count > max) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

const SIGNATURE_PATTERN = /^0x[0-9a-fA-F]{130}$/;

async function createApp() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required");
  const rpcUrl = process.env.RPC_URL || "http://127.0.0.1:8545";
  const deployFile = process.env.DEPLOYMENT_FILE || path.join(ROOT, "deployments", "localhost.json");
  const deployment = JSON.parse(fs.readFileSync(deployFile, "utf8"));

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const network = await provider.getNetwork();
  const abis = {};
  const c = {};
  for (const [key, name] of Object.entries(NAMES)) {
    abis[name] = loadAbi(name);
    c[key] = new ethers.Contract(deployment.contracts[key], abis[name], provider);
  }
  const store = await createStore();
  const auth = new AuthService({ credentials: c.credentials, access: c.access });

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));
  app.use("/api", rateLimit({ windowMs: 60000, max: 1000 }));

  const wrap = (fn) => (req, res) =>
    fn(req, res).catch((e) => res.status(e.status || 400).json({ error: e.message }));

  function authed(...roles) {
    return async (req, res, next) => {
      try {
        const header = req.headers.authorization || "";
        const token = header.startsWith("Bearer ") ? header.slice(7) : null;
        if (!token) return res.status(401).json({ error: "Missing token" });
        const payload = jwt.verify(token, secret);
        const role = ROLE_NAMES[Number(await c.access.roleOf(payload.address))];
        if (role === "None") return res.status(403).json({ error: "No role assigned" });
        if (roles.length && !roles.includes(role)) return res.status(403).json({ error: "Role not allowed" });
        req.user = { address: payload.address, role };
        next();
      } catch (e) {
        res.status(401).json({ error: "Invalid token" });
      }
    };
  }

  app.get("/api/config", (req, res) => {
    res.json({
      chainId: Number(network.chainId),
      rpcUrl: process.env.PUBLIC_RPC_URL || rpcUrl,
      addresses: deployment.contracts,
      abis,
    });
  });

  app.post("/api/auth/challenge", wrap(async (req, res) => {
    const address = validateAddress(req.body.address);
    res.json({ message: auth.createChallenge(address) });
  }));

  app.post("/api/auth/login", wrap(async (req, res) => {
    const address = validateAddress(req.body.address);
    const signature = req.body.signature;
    if (typeof signature !== "string" || !SIGNATURE_PATTERN.test(signature)) throw new Error("Invalid signature");
    try {
      const session = await auth.login(address, signature);
      const token = jwt.sign({ address: session.address }, secret, { expiresIn: "1h" });
      res.json({ token, address: session.address, role: session.role });
    } catch (e) {
      const registered = await c.identity.isActive(address);
      res.status(401).json({ error: e.message, registered });
    }
  }));

  app.post("/api/profile", wrap(async (req, res) => {
    const address = await auth.proveWallet(validateAddress(req.body.address), String(req.body.signature));
    const profile = {
      did: validateDid(req.body.did),
      name: validateText(req.body.name, 80),
      email: validateEmail(req.body.email),
      phone: validatePhone(req.body.phone),
    };
    const hash = profileHash(profile);
    await store.save({ address, ...profile, profileHash: hash });
    res.json({ profileHash: hash });
  }));

  app.get("/api/me", authed(), wrap(async (req, res) => {
    const { address, role } = req.user;
    res.json({
      address,
      role,
      credential: await c.credentials.verifyCredential(address),
      profile: await store.get(address),
    });
  }));

  app.get("/api/members", authed("Executive"), wrap(async (req, res) => {
    const events = await c.identity.queryFilter(c.identity.filters.MemberRegistered());
    const rows = [];
    for (const ev of events) {
      const wallet = ev.args.wallet;
      const profile = await store.get(wallet);
      rows.push({
        address: wallet,
        did: ev.args.did,
        name: profile ? profile.name : null,
        role: ROLE_NAMES[Number(await c.access.roleOf(wallet))],
        active: await c.identity.isActive(wallet),
        credential: await c.credentials.verifyCredential(wallet),
      });
    }
    res.json(rows);
  }));

  async function chainNow() {
    return (await provider.getBlock("latest")).timestamp;
  }

  app.get("/api/elections", authed(), wrap(async (req, res) => {
    const count = Number(await c.voting.electionCount());
    const events = await c.voting.queryFilter(c.voting.filters.CandidateAdded());
    const out = [];
    for (let i = 0; i < count; i++) {
      const e = await c.voting.getElection(i);
      const closed = e.closed;
      let results = null;
      if (closed) {
        const r = await c.voting.getResult(i);
        results = r[1].map((v) => Number(v));
      }
      const candidates = events
        .filter((ev) => Number(ev.args.electionId) === i)
        .map((ev) => ({
          id: Number(ev.args.candidateId),
          name: ev.args.name,
          votes: results ? results[Number(ev.args.candidateId)] : null,
        }));
      out.push({
        id: i,
        title: e.title,
        start: Number(e.start),
        end: Number(e.end),
        closed,
        candidates,
        voted: await c.voting.hasVoted(i, req.user.address),
      });
    }
    res.json({ now: await chainNow(), elections: out });
  }));

  app.get("/api/meetings", authed(), wrap(async (req, res) => {
    const count = Number(await c.attendance.meetingCount());
    const out = [];
    for (let i = 0; i < count; i++) {
      const m = await c.attendance.getMeeting(i);
      out.push({
        id: i,
        title: m.title,
        start: Number(m.start),
        end: Number(m.end),
        attendees: Number(m.attendees),
        attended: await c.attendance.hasAttended(i, req.user.address),
      });
    }
    res.json({ now: await chainNow(), meetings: out });
  }));

  app.get("/api/audit", authed("Auditor", "Executive"), wrap(async (req, res) => {
    const total = Number(await c.audit.logCount());
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));
    // getLogs checks the caller's role, so the read call is made on behalf of the logged-in user.
    const logs = await c.audit.getLogs.staticCall(offset, limit, { from: req.user.address });
    const rows = logs.map((l, i) => ({
      id: offset + i,
      actor: l.actor,
      action: l.action,
      targetId: l.targetId.toString(),
      timestamp: Number(l.timestamp),
    }));
    res.json({ total, logs: rows.reverse() });
  }));

  const staticDir = process.env.STATIC_DIR || path.join(ROOT, "client", "dist");
  if (fs.existsSync(path.join(staticDir, "index.html"))) {
    app.use(express.static(staticDir));
    app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(staticDir, "index.html")));
  }
  return app;
}

if (require.main === module) {
  createApp()
    .then((app) => {
      const port = Number(process.env.PORT || 4000);
      app.listen(port, () => console.log(`Server listening on port ${port}`));
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

module.exports = { createApp };
