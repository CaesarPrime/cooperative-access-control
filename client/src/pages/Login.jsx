import React, { useState } from "react";
import { api, setToken } from "../api.js";
import { getSigner, errMsg } from "../wallet.js";

export default function Login({ config, onSession, onNeedRegistration }) {
  const [testKey, setTestKey] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function connect(useTestKey) {
    setBusy(true);
    setMsg("");
    try {
      const signer = await getSigner(useTestKey ? testKey.trim() : null, config.rpcUrl);
      const address = await signer.getAddress();
      const { message } = await api.challenge(address);
      const signature = await signer.signMessage(message);
      try {
        const s = await api.login(address, signature);
        setToken(s.token);
        onSession({ signer, address, role: s.role });
      } catch (e) {
        if (e.data && e.data.registered === false) {
          onNeedRegistration({ signer, address });
        } else {
          throw e;
        }
      }
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login card">
      <h1>Cooperative Access Control</h1>
      <p className="muted">Sign in with your wallet. No password is used: you prove your identity by signing a one-time challenge.</p>
      <p>
        <button id="btn-metamask" className="primary" disabled={busy} onClick={() => connect(false)}>
          Connect MetaMask
        </button>
      </p>
      <div className="divider">or, for demonstration only</div>
      <label htmlFor="test-key">Test wallet private key</label>
      <input id="test-key" type="password" value={testKey} onChange={(e) => setTestKey(e.target.value)} placeholder="0x..." />
      <button id="btn-test" className="primary" disabled={busy} onClick={() => connect(true)}>
        Log in with test wallet
      </button>
      {msg && <div className="msg error">{msg}</div>}
    </div>
  );
}
