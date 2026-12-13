# Repository Consolidation and Merge Notes

## Resulting canonical implementation

Following the merge of PR #1 (`feature/member2-milestone-integration` into `main`), this repository consolidates the duplicate nested upload (`SC6106_Escrow_Marketplace_Merged/escrow-marketplace/`) into a single canonical root-level codebase while preserving the root `.gitignore`, GitHub Actions CI workflow (`.github/workflows/ci.yml`), and module `.env.example` templates.

The active implementation evolves the original one-shot ETH starter into a milestone-based freelance escrow platform using `MockUSDC` (6 decimals), independent milestone settlement, deadline and timeout handling, pull-payment claimable balances and withdrawals, and a separate `DisputeResolution` contract with primary/backup arbitrator authority switching.

## Compatibility decision

The original starter's `contracts/contracts/Dispute.sol` and its ETH-based `Escrow.sol` are intentionally not retained alongside the active contracts because they implement an incompatible interface. The active smart contracts are:

- `contracts/contracts/Escrow.sol`
- `contracts/contracts/DisputeResolution.sol`
- `contracts/contracts/MockUSDC.sol`

## Active component manifest

| Area | Active implementation |
|---|---|
| Frontend | React + Vite + ethers v6, milestone-based UI (`frontend/`) |
| Backend | Express + ethers v6 + PostgreSQL projection (`backend/`) |
| Database | `orders` and `milestones` schema (`database/schema.sql`) |
| Token | `MockUSDC` ERC-20, 6 decimals (`contracts/contracts/MockUSDC.sol`) |
| Escrow | Milestone-based `Escrow.sol` (`contracts/contracts/Escrow.sol`) |
| Dispute | `DisputeResolution.sol` (`contracts/contracts/DisputeResolution.sol`) |
| Tests | Hardhat contract suite (`contracts/test/`) and CI workflow (`.github/workflows/ci.yml`) |
| Deployment | Hardhat local / Sepolia scripts (`contracts/scripts/`); Docker Compose PostgreSQL (`compose.yaml`) |
| Documentation | Root `README.md`, `docs/*.md`, and `contracts/*.md` guides |

## Pre-submission checklist

1. Run the setup and tests in `README.md`, `contracts/TESTING.md`, and `docs/TEST_PLAN.md`.
2. Confirm frontend and backend environment variables match the same deployment and chain ID.
3. Re-run tests locally on the final commit; do not treat documentation coverage labels as a substitute for fresh runs.
4. Verify the documented Sepolia addresses and bindings on the intended network.
5. Complete browser-based MetaMask verification, cloud deployment, screenshots, and the final evaluation report.
6. Never commit `.env`, private keys, wallet seed phrases, or confidential deliverables.

This repository is a coursework/testnet implementation, not an audited production escrow service.
