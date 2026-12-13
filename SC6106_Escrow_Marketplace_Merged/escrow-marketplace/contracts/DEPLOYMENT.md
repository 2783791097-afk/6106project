# TrustMilestone Sepolia deployment

Deployed 2026-12-13 to Ethereum Sepolia (chain ID 11155111) with
`scripts/deploy.js --network sepolia`, followed by a seeded acceptance order
run with `scripts/seed-sepolia.js --network sepolia`. Testnet only; MockUSDC
has no monetary value.

## Contracts

| Contract | Address | Deploy transaction | Block |
| --- | --- | --- | --- |
| MockUSDC | [`0xe9be41b0a0AfE06C29f73a755987249D057E0cFa`](https://sepolia.etherscan.io/address/0xe9be41b0a0AfE06C29f73a755987249D057E0cFa) | [`0xfcf003ab069b5cdfcc2a2301d4a3bd3c51af7ba2e5c064d98ab21b2064a51794`](https://sepolia.etherscan.io/tx/0xfcf003ab069b5cdfcc2a2301d4a3bd3c51af7ba2e5c064d98ab21b2064a51794) | 12323949 |
| Escrow | [`0xdc50f80954d13665898C1b1c988109eA438BA303`](https://sepolia.etherscan.io/address/0xdc50f80954d13665898C1b1c988109eA438BA303) | [`0x59ffc764cca3eb4bad5b9959abea462d5a2a3d231eec088bc8b095f29e1d03ac`](https://sepolia.etherscan.io/tx/0x59ffc764cca3eb4bad5b9959abea462d5a2a3d231eec088bc8b095f29e1d03ac) | 12323950 |
| DisputeResolution | [`0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1`](https://sepolia.etherscan.io/address/0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1) | [`0x8074c4813ce3b502e4338064a6b44dc859358699a43981e8dfae76e1fa81f112`](https://sepolia.etherscan.io/tx/0x8074c4813ce3b502e4338064a6b44dc859358699a43981e8dfae76e1fa81f112) | 12323951 |

- Deployer / employer: `0x95bBaa8a8516228e9Cb808d4BCE12aAa9FE2fcbf`
  (balance 0.022060 ETH before deployment, 0.014675 ETH after deployment and seeding)
- Resolver binding (`Escrow.bindResolver`): transaction
  [`0x1ab7842a8c13a27f401634d003066182b6f178873365fff599ee83c69913258c`](https://sepolia.etherscan.io/tx/0x1ab7842a8c13a27f401634d003066182b6f178873365fff599ee83c69913258c),
  block 12323954. Verified on chain afterwards: `Escrow.token()` is the
  MockUSDC address, `Escrow.resolver()` is the DisputeResolution address and
  `DisputeResolution.escrow()` is the Escrow address.

## Source verification

Verified on Etherscan (2026-12-13) with
`npx hardhat verify --network sepolia <address> <constructor args>`; the
`etherscan.apiKey` config reads `ETHERSCAN_API_KEY` from `.env`:

- MockUSDC (no constructor args):
  [verified source](https://sepolia.etherscan.io/address/0xe9be41b0a0AfE06C29f73a755987249D057E0cFa#code)
- Escrow (constructor arg: MockUSDC address):
  [verified source](https://sepolia.etherscan.io/address/0xdc50f80954d13665898C1b1c988109eA438BA303#code)
- DisputeResolution (constructor arg: Escrow address):
  [verified source](https://sepolia.etherscan.io/address/0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1#code)

Note: on the deployment PC the system DNS resolved `api.etherscan.io` to an
unreachable address, so verification ran with a Node `dns.lookup` preload
pinning that host to a real Etherscan API IP (TLS hostname unchanged). On a
network with working DNS the plain commands above work as-is.

## Seeded acceptance order

Order ID 1 on the Escrow above: 1,000 MockUSDC in milestones of 200 / 500 /
300, review window 1 day, arbitration window 2 days, no backup arbitrator.
The employer is the deployer; freelancer
`0x19aDc4C1d63C6F155c5A5d387B5Cee8D2d01d300` and primary arbitrator
`0xd941ea537DB6C5460591dA2dd9336AEfe3ee24d2` are dedicated test wallets
funded with 0.003 Sepolia ETH each for gas.

| Step | Transaction | Block |
| --- | --- | --- |
| Fund freelancer gas (0.003 ETH) | `0x2882055ee6e6a50e6727918c3efb4563650896c4277edb34e72ea4bd358a4a97` | 12323957 |
| Fund arbitrator gas (0.003 ETH) | `0x587f9758838844e29ee6fe7f2df738cf7adadf89816cfc73f90d49de01a8ec24` | 12323959 |
| Create order (200/500/300) | `0xf0658c606987065ec8e4317ad537211c82e79604fba191f4e0f030088d305240` | 12323960 |
| Approve 1,000 MockUSDC | `0xb28c768fd95f0e38b395329649ffee81199b9af30320862b9a530a3db353740b` | 12323961 |
| Fund order | `0x37920803548d14f574f3ec22db8a295c35036714b450ebe91e01746c79fabd96` | 12323966 |
| Submit milestone 0 (200) | `0x4a2cabafa808a46bed7a44fbdd24550dc70030c5e764f47adc67f9f4353a4dd9` | 12323967 |
| Approve milestone 0 | `0xa9c6ea2f7d5eebc09907547aa78bfd97c29aa0ca2ad45de8148a5617552b4bc7` | 12323975 |
| Submit milestone 1 (500) | `0xdd4ad036007f44c5a5b8b3bfcd009a0c22658af991df16a110524e3016460b73` | 12323976 |
| Raise dispute on milestone 1 | `0x20b2f96032eacd9351997253039a61b2613ea1191f68663a42ccc3a27a879626` | 12323977 |
| Rule milestone 1: 350 / 150 | `0x20d7528afd2514873fe80293f16a7e07ae34b60d65b1833d2a83194ab95f4e27` | 12323978 |
| Submit milestone 2 (300) | `0x8698aa79f8bd27e03df289b893113c89dec8a82f0b4b2fe0e67764627342f1f9` | 12323979 |
| Approve milestone 2 | `0x26efd1ba98cf09b66e1e2933956d9568af2525cd965056ac8bd65ba9e2534219` | 12323980 |
| Freelancer withdraw | `0xa6905b697a086b7e0386dd3fd62cc82ff816d74e61257cf2063e97601e83e5bc` | 12323981 |
| Employer withdraw | `0x833a74d3d6157860068cd396cd12e5efe59adaffda832c160dc96b2081c9068e` | 12323982 |

Verified final state (independent on-chain reads after seeding):

- Order status Settled, settled count 3; all three milestones Settled with
  allocations 200/0, 350/150 and 300/0 (freelancer/employer).
- Dispute case (order 1, milestone 1) Closed, amount 500, ruling
  350 to freelancer / 150 to employer.
- Claimable balances 0 for both parties; freelancer holds 850 MockUSDC,
  employer recovered 150 (999,150 of the initial 1,000,000), Escrow token
  balance 0.

## Notes

- The deployer account is an EIP-7702 delegated EOA, so its transactions use
  noticeably more gas than the plain-account figures in `TESTING.md`; at
  Sepolia's near-zero base fee the cost remained negligible.
- The public RPC occasionally lagged on nonce/state reads during seeding;
  `scripts/seed-sepolia.js` therefore sends with explicit pending nonces,
  retries nonce-gap rejections and can resume an existing order via the
  `ORDER_ID` environment variable.
