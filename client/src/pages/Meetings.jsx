import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { errMsg, formatTime } from "../wallet.js";

export default function Meetings({ ctx }) {
  const c = ctx.contracts;
  const isExec = ctx.role === "Executive";
  const canAttend = ctx.role === "Executive" || ctx.role === "Member";
  const [data, setData] = useState({ now: 0, meetings: [] });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [startMin, setStartMin] = useState("5");
  const [hours, setHours] = useState("3");

  const load = async () => setData(await api.meetings());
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
    return c.attendance.createMeeting(title, start, start + Number(hours) * 3600);
  }

  return (
    <>
      {msg && <div className="msg">{msg}</div>}
      {error && <div className="msg error">{error}</div>}
      {data.meetings.map((m) => {
        const open = data.now >= m.start && data.now <= m.end;
        return (
          <div className="card" key={m.id}>
            <h2>{m.title} <span className={`badge ${open ? "ok" : "warn"}`}>{open ? "Open" : data.now < m.start ? "Upcoming" : "Ended"}</span></h2>
            <p className="muted">{formatTime(m.start)} - {formatTime(m.end)}</p>
            <p>Attendees recorded: <strong>{m.attendees}</strong></p>
            {m.attended && <p><strong>You attended</strong></p>}
            {open && canAttend && !m.attended && (
              <button className="primary" onClick={() => act(() => c.attendance.markAttendance(m.id), "Attendance recorded.")}>Mark attendance</button>
            )}
          </div>
        );
      })}
      {data.meetings.length === 0 && <p className="muted">No meetings yet.</p>}
      {isExec && (
        <div className="card">
          <h2>Create meeting</h2>
          <label htmlFor="mt-title">Title</label>
          <input id="mt-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="row">
            <div>
              <label htmlFor="mt-start">Opens in (minutes)</label>
              <input id="mt-start" value={startMin} onChange={(e) => setStartMin(e.target.value)} />
            </div>
            <div>
              <label htmlFor="mt-hours">Lasts (hours)</label>
              <input id="mt-hours" value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
          </div>
          <button className="primary" onClick={() => act(create, "Meeting created.")}>Create meeting</button>
        </div>
      )}
    </>
  );
}
