import React, { useState } from "react";
import { api } from "../api.js";
import { makeContracts, errMsg, short } from "../wallet.js";

export default function Register({ config, wallet, onBack }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const did = `did:coop:${wallet.address.slice(2, 12).toLowerCase()}`;

  async function submit() {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      const { message } = await api.challenge(wallet.address);
      const signature = await wallet.signer.signMessage(message);
      const { profileHash } = await api.profile({ address: wallet.address, signature, did, name, email, phone });
      const c = makeContracts(wallet.signer, config);
      const tx = await c.identity.registerMember(did, profileHash);
      await tx.wait();
      setMsg("Registration submitted. An Executive Officer must approve your membership and issue your credential.");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <div className="card" style={{ maxWidth: 520, margin: "40px auto" }}>
        <h2>Member registration</h2>
        <p className="muted">
          Wallet {short(wallet.address)} is not registered yet. Your profile is stored off-chain; only its hash is written to the blockchain.
        </p>
        <label htmlFor="reg-did">Decentralized identifier (DID)</label>
        <input id="reg-did" value={did} readOnly />
        <label htmlFor="reg-name">Full name</label>
        <input id="reg-name" value={name} onChange={(e) => setName(e.target.value)} />
        <label htmlFor="reg-email">Email address</label>
        <input id="reg-email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="reg-phone">Phone number</label>
        <input id="reg-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button id="btn-register" className="primary" disabled={busy} onClick={submit}>Register</button>{" "}
        <button className="small" onClick={onBack}>Back</button>
        {msg && <div className="msg">{msg}</div>}
        {error && <div className="msg error">{error}</div>}
      </div>
    </main>
  );
}
