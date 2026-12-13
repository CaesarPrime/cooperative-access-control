import React, { useEffect, useState } from "react";
import { api, setToken } from "./api.js";
import { makeContracts } from "./wallet.js";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Members from "./pages/Members.jsx";
import Elections from "./pages/Elections.jsx";
import Meetings from "./pages/Meetings.jsx";
import AuditLog from "./pages/AuditLog.jsx";

export default function App() {
  const [config, setConfig] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null); // wallet that needs to register
  const [session, setSession] = useState(null);
  const [tab, setTab] = useState("dashboard");

  useEffect(() => {
    api.config().then(setConfig).catch((e) => setError(e.message));
  }, []);

  if (error) return <main><div className="msg error">{error}</div></main>;
  if (!config) return <main><p className="muted">Loading...</p></main>;

  function startSession(s) {
    setPending(null);
    setSession({ ...s, contracts: makeContracts(s.signer, config) });
    setTab("dashboard");
  }

  function logout() {
    setToken(null);
    setSession(null);
    setPending(null);
  }

  if (!session) {
    return (
      <>
        <header><h1>Cooperative Access Control</h1></header>
        {pending ? (
          <Register config={config} wallet={pending} onBack={logout} />
        ) : (
          <Login config={config} onSession={startSession} onNeedRegistration={setPending} />
        )}
      </>
    );
  }

  const role = session.role;
  const tabs = [["dashboard", "Dashboard"]];
  if (role === "Executive") tabs.push(["members", "Members"]);
  tabs.push(["elections", "Elections"], ["meetings", "Meetings"]);
  if (role === "Executive" || role === "Auditor") tabs.push(["audit", "Audit Log"]);

  return (
    <>
      <header>
        <h1>Cooperative Access Control</h1>
        <div>
          <span className="badge">{role}</span>{" "}
          <button className="small" onClick={logout}>Log out</button>
        </div>
      </header>
      <nav>
        {tabs.map(([id, label]) => (
          <button key={id} data-nav={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      <main>
        {tab === "dashboard" && <Dashboard ctx={session} />}
        {tab === "members" && <Members ctx={session} />}
        {tab === "elections" && <Elections ctx={session} />}
        {tab === "meetings" && <Meetings ctx={session} />}
        {tab === "audit" && <AuditLog ctx={session} />}
      </main>
    </>
  );
}
