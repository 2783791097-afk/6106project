# Process Flow

## Normal workflow
1. Client connects MetaMask.
2. Client enters freelancer wallet, description and amount.
3. Client calls `createOrder` and attaches ETH.
4. Freelancer calls `submitWork(orderId, workURI)`.
5. Client reviews work off-chain and calls `releasePayment(orderId)`.
6. Escrow transfers the held amount to the freelancer.

## Dispute workflow
1. Either party calls `openDispute(orderId, reason)`.
2. Escrow calls Dispute to register the case.
3. Configured arbitrator reviews evidence outside the contract.
4. Arbitrator calls `resolveDispute(orderId, freelancerWins)`.
5. Dispute calls Escrow `settleDispute`; Escrow transfers funds to the selected party.
