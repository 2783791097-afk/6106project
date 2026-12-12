# System Architecture

```text
Browser: React + Vite
  |-- MetaMask / ethers --> Escrow.sol --> Dispute.sol
  |                               ^           |
  |                               |-----------| settlement call
  `-- HTTPS / JSON --> Express API --> Supabase / PostgreSQL
                         off-chain metadata only
```

## Trust boundaries
- Wallet signs transactions; backend must never request or store seed phrases/private keys.
- Contracts enforce custody and on-chain state transitions.
- Database stores descriptive metadata; it cannot override on-chain balances or status.
- Use access-controlled file storage for supporting work files; store only references or hashes on-chain where appropriate.

## Lifecycle
`Funded -> Submitted -> Released`
`Funded/Submitted -> Disputed -> Released or Refunded`
