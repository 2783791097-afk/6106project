# Interfaces
Escrow: createOrder(address,string) payable, submitWork(uint256,string), releasePayment(uint256), openDispute(uint256,string), getOrder(uint256), nextOrderId(), disputeContract(). Dispute: cases(uint256), arbitrator(), resolveDispute(uint256,bool). Escrow registers dispute; Dispute calls settleDispute on Escrow.
API: GET /api/health, GET /api/orders, GET /api/orders/:id, POST /api/orders/:id/sync. Sync reads verified chain state; no user-supplied metadata writes. Database key is chain ID + contract address + order ID. Chain remains authoritative.
