import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { errMsg, formatTime } from "../wallet.js";

function status(e, now) {
  if (e.closed) return "Closed";
  if (now < e.start) return "Upcoming";
  if (now <= e.end) return "Open";
  return "Ended";
}

export default function Elections({ ctx }) {
  const c = ctx.contracts;
  const isExec = ctx.role === "Executive";
  const canVote = ctx.role === "Executive" || ctx.role === "Member";
  const [data, setData] = useState({ now: 0, elections: [] });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [startMin, setStartMin] = useState("5");
  const [hours, setHours] = useState("24");
  const [candidate, setCandidate] = useState({});

  const load = async () => setData(await api.elections());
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

  async function create() {
    const block = await ctx.signer.provider.getBlock("latest");
    const start = block.timestamp + Number(startMin) * 60;
    return c.voting.createElection(title, start, start + Number(hours) * 3600);
  }

  return (
    <>
      {msg && <div className="msg">{msg}</div>}
      {error && <div className="msg error">{error}</div>}
      {data.elections.map((e) => {
        const st = status(e, data.now);
        return (
          <div className="card" key={e.id}>
            <h2>{e.title} <span className={`badge ${st === "Open" ? "ok" : "warn"}`}>{st}</span></h2>
            <p className="muted">Opens {formatTime(e.start)} - closes {formatTime(e.end)}</p>
            {e.voted && <p><strong>You have voted</strong></p>}
            <div className="candidates">
              {e.candidates.map((cand) => (
                <div key={cand.id}>
                  {st === "Open" && canVote && !e.voted ? (
                    <button className="primary" onClick={() => act(() => c.voting.castVote(e.id, cand.id), "Vote recorded.")}>
                      Vote: {cand.name}
                    </button>
                  ) : (
                    <span className="badge">{cand.name}{cand.votes !== null ? `: ${cand.votes} votes` : ""}</span>
                  )}
                </div>
              ))}
            </div>
            {isExec && st === "Upcoming" && (
              <div className="row" style={{ marginTop: 14 }}>
                <div>
                  <input placeholder="Candidate name" value={candidate[e.id] || ""} onChange={(ev) => setCandidate({ ...candidate, [e.id]: ev.target.value })} />
                </div>
                <div>
                  <button className="small" onClick={() => act(() => c.voting.addCandidate(e.id, candidate[e.id] || ""), "Candidate added.")}>Add candidate</button>
                </div>
              </div>
            )}
            {isExec && st === "Ended" && (
              <button className="small" onClick={() => act(() => c.voting.closeElection(e.id), "Election closed.")}>Close election and publish result</button>
            )}
          </div>
        );
      })}
      {data.elections.length === 0 && <p className="muted">No elections yet.</p>}
      {isExec && (
        <div className="card">
          <h2>Create election</h2>
          <label htmlFor="el-title">Title</label>
          <input id="el-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="row">
            <div>
              <label htmlFor="el-start">Opens in (minutes)</label>
              <input id="el-start" value={startMin} onChange={(e) => setStartMin(e.target.value)} />
            </div>
            <div>
              <label htmlFor="el-hours">Lasts (hours)</label>
              <input id="el-hours" value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
          </div>
          <button className="primary" onClick={() => act(create, "Election created.")}>Create election</button>
        </div>
      )}
    </>
  );
}
