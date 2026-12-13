import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { errMsg, formatTime, short } from "../wallet.js";

export default function AuditLog() {
  const [data, setData] = useState({ total: 0, logs: [] });
  const [error, setError] = useState("");

  useEffect(() => {
    api.audit().then(setData).catch((e) => setError(errMsg(e)));
  }, []);

  return (
    <div className="card">
      <h2>Audit log <span className="muted">({data.total} records, read-only)</span></h2>
      {error && <div className="msg error">{error}</div>}
      <table>
        <thead>
          <tr><th>#</th><th>Time</th><th>Actor</th><th>Action</th><th>Target</th></tr>
        </thead>
        <tbody>
          {data.logs.map((l) => (
            <tr key={l.id}>
              <td>{l.id}</td>
              <td>{formatTime(l.timestamp)}</td>
              <td>{short(l.actor)}</td>
              <td>{l.action}</td>
              <td>{l.targetId.length > 12 ? short("0x" + BigInt(l.targetId).toString(16).padStart(40, "0")) : l.targetId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
