# System Architecture

## Components

```text
Employer / Freelancer / Arbitrator
              |
              v
       React + Vite UI
              |
        MetaMask + ethers
              |
              v
       Ethereum network
       |       |        |
       v       v        v
    MockUSDC  Escrow  DisputeResolution
                ^          |
                |__________|
              contract calls

React UI ---- HTTPS/JSON ----> Express API ----> PostgreSQL
                                  |
                                  +-- verified read-only projection
                                      of on-chain orders/milestones
```

## Responsibilities

| Component | Responsibility |
|---|---|
| React + Vite | Order creation, milestone management, wallet actions, status display and dispute workflow. |
| MetaMask + ethers v6 | Connects the user's wallet and signs user-authorized transactions. |
| MockUSDC | Demonstration ERC-20 token with 6 decimals; no real monetary value. |
| Escrow.sol | Creates and funds orders, manages milestone states, enforces deadlines, allocates credits and processes withdrawals. |
| DisputeResolution.sol | Registers disputes, records evidence digests and authorizes the eligible arbitrator to allocate the disputed milestone. |
| Express API | Validates deployment bindings and exposes a read-only index/projection API. |
| PostgreSQL | Stores indexed order and milestone snapshots for listing and retrieval. |

## Trust and data boundaries

- On-chain contract state is authoritative for token custody, order state,
  milestone state, allocations and claimable balances.
- The backend reads from the configured chain and stores a projection. It must
  not accept client-supplied financial state as authoritative.
- Wallet private keys and seed phrases must never be sent to or stored by the
  frontend application server or backend.
- Terms, delivery details and dispute evidence originals remain off-chain;
  hashes are committed on-chain. Do not put confidential files or personal
  information in public transactions.
- The arbitrator makes a human decision; the contract enforces who may submit
  that decision and how the resulting funds are allocated.

## Deployment binding checks

The backend verifies that:
- the configured Escrow, DisputeResolution and MockUSDC addresses contain code;
- `Escrow.token()` matches the configured token;
- `Escrow.resolver()` matches the configured DisputeResolution contract; and
- `DisputeResolution.escrow()` points back to the configured Escrow contract.

The frontend must use addresses from the same deployment and the matching
`VITE_CHAIN_ID`.
