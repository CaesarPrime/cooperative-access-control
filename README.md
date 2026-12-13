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
| `scripts/` | Deployment and measurement scripts |
| `test/` | Hardhat tests (T01–T18) |
| `server/` | Node.js and Express API, authentication service |
| `client/` | React.js web interface |
| `network/` | Besu network configuration |
| `docs/` | Documentation |

## Contracts

IdentityRegistry, CredentialRegistry, AccessManager, Voting, Attendance, AuditLog.

## Roles

Member, Executive Officer, Auditor. The deployer account is the first Executive Officer.

## Licence

MIT
