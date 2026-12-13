# Merge Notes

## Resulting implementation

This merged repository uses the `6106project-feature-member2-milestone-integration`
project as the canonical implementation and incorporates the compatible project
structure and supporting documentation from the original
`SC6106_Escrow_Marketplace_Full` starter.

The feature branch is a substantial evolution of the original one-shot ETH escrow:
it implements milestone-based work orders, MockUSDC (6 decimals), independent
milestone settlement, deadline handling, claimable balances and withdrawals,
and a separate DisputeResolution contract with primary/backup arbitrator logic.

## Important compatibility decision

The original starter's `contracts/contracts/Dispute.sol` and its ETH-based
`Escrow.sol` are intentionally not copied over. They implement a different
contract interface and are incompatible with the milestone-based `Escrow.sol`,
`DisputeResolution.sol`, `MockUSDC.sol`, frontend ABI and backend indexer.

Keeping both versions under the same active contract paths would create duplicate
or conflicting project implementations. The active contracts are:

- `contracts/contracts/Escrow.sol`
- `contracts/contracts/DisputeResolution.sol`
- `contracts/contracts/MockUSDC.sol`

## Main integrated components

- React + Vite + ethers v6 frontend
- MetaMask wallet integration
- Hardhat Solidity project and deployment scripts
- Express API with verified on-chain state projection
- PostgreSQL schema for orders and milestones
- Contract ABI exports and contract interaction diagrams
- Contract test suite, security notes, deployment notes and quickstart guide
- Docker Compose PostgreSQL setup
- GitHub Actions workflow

## Before submission

1. Run the setup and tests in `README.md` and `contracts/TESTING.md`.
2. Confirm the current frontend and backend environment variables match the same deployment.
3. Re-run tests locally; do not treat documentation coverage labels as a substitute for your own run.
4. Verify the documented Sepolia addresses and seeded scenario on the intended network.
5. Complete browser-based MetaMask checks, cloud deployment, screenshots and the final evaluation report.
6. Never commit `.env`, private keys, wallet seed phrases or confidential deliverables.

This repository is a coursework/testnet implementation, not an audited production
escrow service.
