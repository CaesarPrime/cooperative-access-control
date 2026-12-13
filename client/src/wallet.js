import { BrowserProvider, Contract, JsonRpcProvider, Wallet } from "ethers";

/** Returns a signer. With a test key (demo only) a local wallet is used; otherwise MetaMask. */
export async function getSigner(testKey, rpcUrl) {
  if (testKey) {
    return new Wallet(testKey, new JsonRpcProvider(rpcUrl));
  }
  if (!window.ethereum) throw new Error("MetaMask was not found in this browser");
  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  return provider.getSigner();
}

export function makeContracts(signer, config) {
  const names = {
    access: "AccessManager",
    audit: "AuditLog",
    identity: "IdentityRegistry",
    credentials: "CredentialRegistry",
    voting: "Voting",
    attendance: "Attendance",
  };
  const out = {};
  for (const [key, name] of Object.entries(names)) {
    out[key] = new Contract(config.addresses[key], config.abis[name], signer);
  }
  return out;
}

export function errMsg(e) {
  return e.reason || e.shortMessage || e.message || String(e);
}

export const short = (a) => (a ? `${a.slice(0, 6)}...${a.slice(-4)}` : "");

export function formatTime(seconds) {
  return new Date(seconds * 1000).toLocaleString();
}
