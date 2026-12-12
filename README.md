# SC6106 — Decentralized Freelance Escrow Marketplace

A starter monorepo for a five-person group project. It provides a basic full-stack structure and an illustrative two-contract escrow workflow. It is a coursework scaffold, not production-ready financial software.

## Stack
- Smart contracts: Solidity 0.8.24 + Hardhat
- Frontend: React + Vite + ethers v6 + MetaMask
- Backend: Node.js + Express
- Database: Supabase/PostgreSQL schema
- Deployment target: Sepolia testnet + public frontend/backend hosting

## Structure
- `contracts/` — Escrow and Dispute contracts, deployment script and tests
- `frontend/` — wallet connection and starter order actions
- `backend/` — REST API starter (in-memory sample storage)
- `database/` — PostgreSQL schema
- `docs/` — scope, architecture, workflow and shared interfaces

## Run locally
### Contracts
```bash
cd contracts
cp .env.example .env
npm install
npx hardhat compile
npx hardhat test
```
For a local chain, run `npx hardhat node` in one terminal, then `npx hardhat run scripts/deploy.js --network localhost` in another.

### Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Runs at `http://localhost:4000`.

### Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Set `VITE_ESCROW_ADDRESS` to the deployed Escrow address. The frontend expects MetaMask to be connected to the same network.

## Suggested ownership
1. Member 1: `docs/` — requirements, evidence, stakeholders, architecture and workflow.
2. Member 2: `contracts/` — Solidity, tests, security review and deployment.
3. Member 3: `frontend/` — UI, MetaMask and contract integration.
4. Member 4: `backend/`, `database/` — API, persistence and cloud deployment.
5. Member 5: cross-module tests, evaluation, report and demonstration.

## Important limitations / TODO
- Backend uses in-memory data; it resets when restarted. Integrate Supabase using `database/schema.sql`.
- Work files are represented by a URI string; add suitable file storage and access control.
- Dispute resolution uses one configured arbitrator address as a simplified model, not decentralized arbitration.
- Add more tests, input validation, event indexing, authentication, rate limiting, monitoring and a security review before final submission.
- Use testnet funds only. Never commit `.env` or expose wallet seed phrases/private keys.
