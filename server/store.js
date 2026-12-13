const fs = require("fs");

/** Off-chain store for member profile data. Uses PostgreSQL when DATABASE_URL is set. */
class MemoryStore {
  constructor() {
    this.map = new Map();
  }
  async save(p) {
    this.map.set(p.address.toLowerCase(), p);
  }
  async get(address) {
    return this.map.get(address.toLowerCase()) || null;
  }
}

class PgStore {
  constructor(pool) {
    this.pool = pool;
  }
  async init() {
    await this.pool.query(
      "CREATE TABLE IF NOT EXISTS profiles (address TEXT PRIMARY KEY, did TEXT NOT NULL, name TEXT NOT NULL, " +
        "email TEXT NOT NULL, phone TEXT NOT NULL, profile_hash TEXT NOT NULL)"
    );
  }
  async save(p) {
    // Parameterised query: user input is never concatenated into the SQL text.
    await this.pool.query(
      "INSERT INTO profiles (address, did, name, email, phone, profile_hash) VALUES ($1, $2, $3, $4, $5, $6) " +
        "ON CONFLICT (address) DO UPDATE SET did = EXCLUDED.did, name = EXCLUDED.name, " +
        "email = EXCLUDED.email, phone = EXCLUDED.phone, profile_hash = EXCLUDED.profile_hash",
      [p.address.toLowerCase(), p.did, p.name, p.email, p.phone, p.profileHash]
    );
  }
  async get(address) {
    const r = await this.pool.query(
      'SELECT address, did, name, email, phone, profile_hash AS "profileHash" FROM profiles WHERE address = $1',
      [address.toLowerCase()]
    );
    return r.rows[0] || null;
  }
}

async function createStore() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require("pg");
    const store = new PgStore(new Pool({ connectionString: process.env.DATABASE_URL }));
    await store.init();
    return store;
  }
  const store = new MemoryStore();
  const demo = process.env.DEMO_PROFILES;
  if (demo && fs.existsSync(demo)) {
    for (const p of JSON.parse(fs.readFileSync(demo, "utf8"))) await store.save(p);
  }
  return store;
}

module.exports = { createStore };
