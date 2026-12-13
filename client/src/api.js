let token = null;

export function setToken(t) {
  token = t;
}

async function request(path, options = {}) {
  const headers = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch("/api" + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || res.statusText);
    err.data = data;
    throw err;
  }
  return data;
}

const post = (path, body) => request(path, { method: "POST", body: JSON.stringify(body) });

export const api = {
  config: () => request("/config"),
  challenge: (address) => post("/auth/challenge", { address }),
  login: (address, signature) => post("/auth/login", { address, signature }),
  profile: (body) => post("/profile", body),
  me: () => request("/me"),
  members: () => request("/members"),
  elections: () => request("/elections"),
  meetings: () => request("/meetings"),
  audit: () => request("/audit?offset=0&limit=100"),
};
