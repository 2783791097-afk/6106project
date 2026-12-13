export const BRAND = {
  name: 'EscrowFlow',
  subtitle: 'Milestone-Based Decentralized Freelance Escrow Marketplace',
  courseCode: 'SC6106',
  courseTitle: 'Enterprise Financial Decentralized Application',
  disclaimerShort: 'Academic testnet prototype. MockUSDC has no monetary value.',
  disclaimerFull:
    'EscrowFlow is an academic testnet prototype created for SC6106 coursework. It uses valueless MockUSDC (mUSDC) demonstration tokens on local/Sepolia test networks and has not been independently audited for real financial custody.',
  publicHashNotice:
    'Only keccak256 (bytes32) digests of project terms, delivery references, dispute reasons, and evidence are written on-chain. Originals remain off-chain; never paste private keys, seed phrases, or secrets.',
  arbitratorDisclosure:
    'Each order configures a primary arbitrator and an optional backup arbitrator whose authority activates at switchAt (dispute opened + arbitrationWindow). This prototype does not provide appeals or legally binding arbitration.',
};
