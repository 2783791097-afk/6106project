# Shared Interfaces

The Solidity interface and call semantics in `contracts/INTERFACE.md` are the
source of truth. This file summarizes the integration contract for the team.

## Contracts

### MockUSDC
- `faucet(uint256 amount)` — obtains demonstration tokens within the faucet cap.
- `approve(address spender, uint256 value)` — authorizes Escrow to transfer the
  employer's token deposit.
- `balanceOf(address account)` and `allowance(address owner,address spender)`.

### Escrow
- `createOrder(OrderInput input)` — creates order and milestone plan.
- `fund(uint256 orderId)` — transfers the exact total MockUSDC deposit into Escrow.
- `cancelOrder(uint256 orderId)` — cancels an eligible unfunded order.
- `submit(uint256 orderId,uint256 milestoneIndex,bytes32 deliveryHash)`.
- `approveMilestone(uint256 orderId,uint256 milestoneIndex)`.
- `raiseDispute(uint256 orderId,uint256 milestoneIndex,bytes32 reasonHash)`.
- `refundOverdue(uint256 orderId,uint256 milestoneIndex)`.
- `claimReviewTimeout(uint256 orderId,uint256 milestoneIndex)`.
- `withdraw(uint256 orderId)`.
- Read methods: `getOrder`, `getMilestone`, `getOrderWithMilestones`,
  `claimableOf`, `nextOrderId`, `token`, `resolver`.

### DisputeResolution
- `openCase(...)` — called by Escrow when a dispute is raised.
- `addEvidence(uint256 orderId,uint256 milestoneIndex,bytes32 digest)`.
- `rule(uint256 orderId,uint256 milestoneIndex,uint256 toFreelancer,uint256 toEmployer)`.
- `getCase(uint256 orderId,uint256 milestoneIndex)`.

## Frontend environment

- `VITE_API_BASE_URL`
- `VITE_ESCROW_ADDRESS`
- `VITE_DISPUTE_ADDRESS`
- `VITE_TOKEN_ADDRESS`
- `VITE_CHAIN_ID`

## Backend environment

- `PORT`
- `CLIENT_ORIGIN`
- `DATABASE_URL`
- `RPC_URL`
- `ESCROW_ADDRESS`
- `DISPUTE_ADDRESS`
- `TOKEN_ADDRESS`

## API

- `GET /api/health` — checks PostgreSQL connectivity and deployment bindings.
- `GET /api/orders` — returns the latest indexed orders for the configured chain and Escrow.
- `GET /api/orders/:id` — returns an indexed order and its milestones.
- `POST /api/orders/:id/sync` — reads the order from the configured contracts and
  updates the database projection. Financial fields are read from chain, not
  accepted from the request body.

See `contracts/INTERFACE.md` for full tuple definitions, enum values, permissions,
time boundaries and transaction sequencing.
