# Integrated Project Manifest

| Area | Merged implementation |
|---|---|
| Contracts | Hardhat Solidity project: MockUSDC, milestone Escrow, DisputeResolution |
| Frontend | Modular React 18 + Vite + ethers v6 EscrowFlow application |
| Wallet | EIP-6963 MetaMask discovery, network checks, role-aware wallet actions |
| Demo | Wallet-free simulated Demo Mode for four identities |
| Backend | Express API, verified on-chain state projection |
| Database | PostgreSQL orders/milestones projection |
| Contract tests | Existing Hardhat suite and invariant/security tests |
| Frontend tests | Bun unit tests under `frontend/tests/` |
| System QA | Member 5 Node/Playwright/PostgreSQL harness under `qa/` |
| CI | Contract tests, frontend build and unit tests, backend syntax, system QA |
| Deployment | Vercel SPA rewrite, Render Blueprint for backend, Supabase PostgreSQL guide, Sepolia instructions |
| Documentation | Setup, architecture, process, interface, deployment, security, test plan, Member 5 report and demo assets |
