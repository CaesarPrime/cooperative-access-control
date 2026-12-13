import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { errMsg, short } from "../wallet.js";

export default function Dashboard({ ctx }) {
  const [me, setMe] = useState(null);
  const [counts, setCounts] = useState({ elections: 0, meetings: 0 });
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        setMe(await api.me());
        const e = await api.elections();
        const m = await api.meetings();
        setCounts({ elections: e.elections.length, meetings: m.meetings.length });
      } catch (err) {
        setError(errMsg(err));
      }
    })();
  }, []);

  if (error) return <div className="msg error">{error}</div>;
  if (!me) return <p className="muted">Loading...</p>;

  return (
    <>
      <div className="card">
        <h2>Welcome{me.profile ? `, ${me.profile.name}` : ""}</h2>
        <table>
          <tbody>
            <tr><th>Wallet</th><td>{short(me.address)}</td></tr>
            <tr><th>Role</th><td><span className="badge">{me.role}</span></td></tr>
            <tr><th>Credential</th><td><span className={`badge ${me.credential ? "ok" : "warn"}`}>{me.credential ? "Valid" : "Not valid"}</span></td></tr>
            {me.profile && <tr><th>Identifier (DID)</th><td>{me.profile.did}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Society activity</h2>
        <p>Elections: <strong>{counts.elections}</strong> &nbsp; Meetings: <strong>{counts.meetings}</strong></p>
      </div>
    </>
  );
}
