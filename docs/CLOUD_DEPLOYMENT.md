# Cloud Deployment Guide

The deployment layout is Vercel (frontend), Render (backend API) and Supabase PostgreSQL. The existing contracts are already deployed on Ethereum Sepolia; this guide does not redeploy them.

## Frontend — Vercel

Import the GitHub repository and set the project Root Directory to `frontend`. The `frontend/vercel.json` file configures Vite, Bun lockfile installation, the production build and SPA fallback routing. Deploy once with a temporary API URL to obtain the Vercel production origin, then replace the API URL after Render is deployed. Add these Production environment variables:

```dotenv
VITE_API_BASE_URL=https://api-placeholder.invalid
VITE_CHAIN_ID=11155111
VITE_ESCROW_ADDRESS=0xdc50f80954d13665898C1b1c988109eA438BA303
VITE_DISPUTE_ADDRESS=0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1
VITE_TOKEN_ADDRESS=0xe9be41b0a0AfE06C29f73a755987249D057E0cFa
```

## Backend — Render

The repository-root `render.yaml` defines a free Node web service with `backend` as its root directory, Node 22, `npm ci`, `npm start` and `/api/health` as its health check. Create a Blueprint from the repository. Supply `DATABASE_URL` from Supabase and `CLIENT_ORIGIN` from the final Vercel production URL when prompted. The blueprint supplies the existing Sepolia contract addresses and a public Sepolia RPC endpoint. If that public RPC is rate-limited, replace it with a provider URL stored only in Render.

## Database — Supabase

Create a PostgreSQL project and execute `database/schema.sql` in its SQL Editor. Use the Session Pooler connection string for the Render backend. Keep the database password private; do not use a public anon key as `DATABASE_URL`.

## Verification

After the backend is deployed, replace the temporary `VITE_API_BASE_URL` in Vercel with the Render URL and redeploy the frontend. Then open `GET /api/health`; expect HTTP 200 and `{\"status\":\"ok\"}`. The endpoint checks database connectivity, deployed contract code and the three cross-contract bindings. Then open the Vercel frontend, connect MetaMask on Sepolia and perform a fresh end-to-end test with dedicated test wallets. Record URLs, contract addresses, transaction hashes, screenshots and actual test results.

## Safety and limitations

Use free tiers unless the team explicitly approves a paid plan. Free services may sleep, pause or have usage limits. This is an unaudited academic testnet prototype; MockUSDC has no monetary value. Never place private keys, seed phrases, database passwords or RPC secrets in `VITE_*` variables or commit them to Git. The backend currently has no authentication or rate limiting, so use it only for the course demonstration and avoid storing sensitive user data.
