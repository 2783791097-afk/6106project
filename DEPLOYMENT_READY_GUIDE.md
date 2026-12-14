# SC6106 Escrow Marketplace — Cloud Deployment Guide

This deployment targets the existing Ethereum Sepolia contracts. It does **not** redeploy contracts or use mainnet funds.

## Hosting layout

- Frontend: Vercel, project root `frontend`
- Backend API: Render, configured by the repository-root `render.yaml`
- PostgreSQL: Supabase PostgreSQL (use its Session Pooler connection string for a hosted Node service)
- Blockchain: Ethereum Sepolia, chain ID `11155111`

## Existing Sepolia contract addresses

| Contract | Address |
|---|---|
| MockUSDC | `0xe9be41b0a0AfE06C29f73a755987249D057E0cFa` |
| Escrow | `0xdc50f80954d13665898C1b1c988109eA438BA303` |
| DisputeResolution | `0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1` |

These addresses are from the repository's deployment record. Verify that they still contain code and that the three cross-contract bindings match before opening the public app.

## 1. Prepare Supabase PostgreSQL

1. Create a Supabase project. Prefer a nearby region such as Singapore if available.
2. Open the SQL Editor and execute the complete contents of `database/schema.sql`.
3. In Project Settings → Database → Connect, copy the **Session Pooler** connection string for an IPv4-compatible external host. Do not use the browser/anon key as a database credential.
4. Keep the database password private. If it contains URL-reserved characters, use the correctly URL-encoded password in the connection string.

## 2. Deploy the frontend to Vercel first

1. Push this repository to a GitHub repository that your Vercel account can access.
2. Import the repository into Vercel. Set **Root Directory** to `frontend` and Framework Preset to Vite.
3. `frontend/vercel.json` configures the Bun lockfile install, Vite build, `dist` output and SPA fallback.
4. Add these Production environment variables. Use a temporary API URL for the first build; replace it after the backend is live.

```dotenv
VITE_API_BASE_URL=https://api-placeholder.invalid
VITE_CHAIN_ID=11155111
VITE_ESCROW_ADDRESS=0xdc50f80954d13665898C1b1c988109eA438BA303
VITE_DISPUTE_ADDRESS=0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1
VITE_TOKEN_ADDRESS=0xe9be41b0a0AfE06C29f73a755987249D057E0cFa
```

5. Deploy and copy the production `https://...vercel.app` origin.

## 3. Deploy the backend to Render

1. In Render, create a new Blueprint and select the same GitHub repository. Render reads the repository-root `render.yaml`.
2. When prompted, set `DATABASE_URL` to the Supabase Session Pooler connection string and `CLIENT_ORIGIN` to the exact Vercel production origin (no trailing slash).
3. Deploy the `sc6106-escrow-api` web service and copy its public `https://...onrender.com` URL.

The Blueprint configures a free Node web service with `backend` as its root directory, Node 22, `npm ci`, `npm start` and `/api/health` as its health check. It supplies the existing Sepolia contract addresses and a public Sepolia RPC endpoint. A public RPC may be rate-limited; if needed, replace it with your own provider URL, kept only in Render's server-side `RPC_URL` variable.

## 4. Connect the frontend to the backend

1. In Vercel Project Settings → Environment Variables, replace `VITE_API_BASE_URL` with the Render URL.
2. Redeploy the frontend so the Vite build includes the correct public API URL.
3. Open `https://YOUR-RENDER-SERVICE.onrender.com/api/health`; expect HTTP 200 and `{"status":"ok"}`.

## 5. End-to-end verification

1. Open the Vercel frontend and connect MetaMask on Sepolia.
2. Check that the app reports the expected Sepolia network and contract addresses.
3. Run a fresh end-to-end test with dedicated test wallets: create and fund an order, submit a milestone, approve it, open a dispute, add evidence, resolve it and withdraw credits.
4. Record the frontend URL, backend URL, deployment date, contract addresses, transaction hashes, screenshots and test results for the technical report.

## Security and cost notes

- Use free tiers only unless the team explicitly approves a paid plan. Free services may sleep, pause or have usage limits.
- This is an unaudited academic testnet prototype. MockUSDC has no monetary value. Do not use Ethereum mainnet or real funds.
- Never put a private key, seed phrase, Supabase database password, RPC provider secret or server credential in frontend `VITE_*` variables or Git.
- `VITE_*` variables are public in the browser bundle. Only the API URL, chain ID and public contract addresses belong there.
- The backend currently has no authentication or rate limiting. Use it only for the course demonstration and avoid storing sensitive user data.
