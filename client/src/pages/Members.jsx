import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { errMsg, short } from "../wallet.js";

const YEAR = 365 * 24 * 60 * 60;

export default function Members({ ctx }) {
  const c = ctx.contracts;
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = async () => setRows(await api.members());
  useEffect(() => {
    load().catch((e) => setError(errMsg(e)));
  }, []);

  async function act(fn, okMessage) {
    setMsg("");
    setError("");
    try {
      const tx = await fn();
      await tx.wait();
      await load();
      setMsg(okMessage);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  async function issue(address) {
    const block = await ctx.signer.provider.getBlock("latest");
    return c.credentials.issueCredential(address, block.timestamp + YEAR);
  }

  async function revoke(address) {
    const id = await c.credentials.latestCredentialId(address);
    return c.credentials.revokeCredential(id);
  }

  return (
    <div className="card">
      <h2>Members and credentials</h2>
      {msg && <div className="msg">{msg}</div>}
      {error && <div className="msg error">{error}</div>}
      <table>
        <thead>
          <tr><th>Name</th><th>DID</th><th>Wallet</th><th>Role</th><th>Credential</th><th>Actions</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.address}>
              <td>{r.name || "-"}</td>
              <td>{r.did}</td>
              <td>{short(r.address)}</td>
              <td><span className="badge">{r.role}</span></td>
              <td><span className={`badge ${r.credential ? "ok" : "warn"}`}>{r.credential ? "Valid" : "None"}</span></td>
              <td>
                {r.address.toLowerCase() !== ctx.address.toLowerCase() && (
                  <>
                    <button className="small" onClick={() => act(() => c.access.assignRole(r.address, 1), "Member approved.")}>Approve as Member</button>
                    <button className="small" onClick={() => act(() => c.access.assignRole(r.address, 3), "Auditor assigned.")}>Make Auditor</button>
                  </>
                )}
                <button className="small" onClick={() => act(() => issue(r.address), "Credential issued.")}>Issue credential</button>
                <button className="small danger" onClick={() => act(() => revoke(r.address), "Credential revoked.")}>Revoke credential</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
