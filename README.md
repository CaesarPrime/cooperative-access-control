# Cooperative Access Control

Blockchain-based secure access control mechanism for cooperative societies.
Solidity smart contracts, Hardhat tests, Node.js server, React client, Hyperledger Besu (QBFT) network.

## Quick start

```bash
git clone <repository-url>
cd cooperative-access-control
npm install
npx hardhat compile
npx hardhat test
```

## Run the application locally

```bash
npx hardhat node                                          # terminal 1: local blockchain
npx hardhat run scripts/seed-demo.js --network localhost  # terminal 2: deploy and create demo data
npm install --prefix client && npm run build --prefix client
JWT_SECRET=change-me DEMO_PROFILES=deployments/demo-profiles.json node server/index.js
```

Open http://127.0.0.1:4000. Log in with MetaMask, or with a test wallet key (demonstration only).

The first Executive Officer is the deployer account. It must register and issue itself a credential before it can log in (done by `seed-demo.js`).
Set `DATABASE_URL` to store member profiles in PostgreSQL; otherwise an in-memory store is used.

## Workflows

| Workflow | Purpose |
|---|---|
| `test.yml` | Compiles, runs the 35 tests, measures gas and latency |
| `screenshots.yml` | Starts the full system and saves Figures 4.2 to 4.8 as an artifact |

## Measurements (Tables 4.7 and 4.8)

```bash
npx hardhat run scripts/measure.js                 # in-process test network
npx hardhat run scripts/measure.js --network besu  # Besu network (see network/)
```

Results are written to `results/measurements-<network>.json`.

## Layout

| Path | Purpose |
|---|---|
| `contracts/` | Solidity smart contracts |
| `scripts/` | Deployment, seed, measurement and screenshot scripts |
| `test/` | Hardhat tests |
| `server/` | Node.js and Express API, authentication service |
| `client/` | React web interface |
| `network/` | Besu network configuration |

## Contracts

IdentityRegistry, CredentialRegistry, AccessManager, Voting, Attendance, AuditLog.

## Roles

Member, Executive Officer, Auditor.

## Licence

MIT
