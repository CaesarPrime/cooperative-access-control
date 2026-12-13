const { ethers } = require("ethers");

const ROLE_NAMES = ["None", "Member", "Executive", "Auditor"];

/**
 * Challenge-signature authentication. The user proves control of the wallet that is bound to
 * their DID by signing a single-use challenge. The credential registry and role are then
 * checked on the blockchain. No passwords are used.
 */
class AuthService {
  constructor({ credentials, access, ttlMs = 60000, now = () => Date.now() }) {
    this.credentials = credentials;
    this.access = access;
    this.ttlMs = ttlMs;
    this.now = now;
    this.challenges = new Map();
  }

  createChallenge(address) {
    const addr = ethers.getAddress(address);
    const nonce = ethers.hexlify(ethers.randomBytes(16));
    const issued = new Date(this.now()).toISOString();
    const message = `Cooperative login\nAddress: ${addr}\nNonce: ${nonce}\nIssued: ${issued}`;
    this.challenges.set(addr, { message, expires: this.now() + this.ttlMs });
    return message;
  }

  /** Consumes the challenge (single use) and checks the signature. Returns the checksummed address. */
  _consume(address, signature) {
    const addr = ethers.getAddress(address);
    const record = this.challenges.get(addr);
    if (!record) throw new Error("No active challenge");
    this.challenges.delete(addr); // single use: a replayed signature finds no challenge
    if (this.now() > record.expires) throw new Error("Challenge expired");

    let recovered;
    try {
      recovered = ethers.verifyMessage(record.message, signature);
    } catch (e) {
      throw new Error("Invalid signature");
    }
    if (recovered !== addr) throw new Error("Invalid signature");
    return addr;
  }

  /** Proves control of the wallet only (used before a member has a credential, e.g. registration). */
  async proveWallet(address, signature) {
    return this._consume(address, signature);
  }

  async login(address, signature) {
    const addr = this._consume(address, signature);
    if (!(await this.credentials.verifyCredential(addr))) {
      throw new Error("Credential invalid, expired or revoked");
    }
    const role = Number(await this.access.roleOf(addr));
    if (role === 0) throw new Error("No role assigned");
    return { address: addr, role: ROLE_NAMES[role] };
  }
}

module.exports = { AuthService, ROLE_NAMES };
