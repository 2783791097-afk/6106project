# Shared Interfaces — Freeze these before parallel coding

## Escrow
- `createOrder(address freelancer, string description)` payable
- `submitWork(uint256 orderId, string workURI)`
- `releasePayment(uint256 orderId)`
- `openDispute(uint256 orderId, string reason)`
- `setDisputeContract(address)` owner-only, one-time
- `settleDispute(uint256 orderId, address winner)` callable only by Dispute
- `getOrder(uint256 orderId)` view

## Dispute
- `openDispute(uint256 orderId, address client, address freelancer, string reason)` callable only by Escrow
- `resolveDispute(uint256 orderId, bool freelancerWins)` callable only by arbitrator

## Backend starter API
- `GET /api/health`
- `GET /api/orders`
- `GET /api/orders/:id`
- `POST /api/orders` — metadata only; wallet transaction remains client-signed
- `POST /api/orders/:id/work` — work URI metadata

On-chain data is authoritative for order parties, deposited amount, lifecycle state and settlement. Off-chain storage is for descriptions, optional profile metadata and supporting files.
