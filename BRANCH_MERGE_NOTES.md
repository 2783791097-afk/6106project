# Branch Merge Notes

## Inputs reviewed

- `6106project-main(1).zip`
- `6106project-feature-backend(1).zip`
- `6106project-feature-frontend(1).zip`
- `6106project-feature-member2-milestone-integration(2).zip`
- `6106project-feature-member5-testing(1).zip`

## Merge decisions

1. **Canonical application and contracts:** `6106project-main` is the baseline.
   The backend feature ZIP is byte-for-byte identical to main. The Member 2
   milestone-integration ZIP contains the same milestone-based Solidity,
   backend and frontend core; its differing documentation is an older,
   reduced ETH-escrow description, so it was not allowed to overwrite the
   canonical MockUSDC milestone specification.
2. **Frontend:** the full modular React/Vite EscrowFlow frontend from
   `feature-frontend` replaces the earlier single-page frontend. Its components,
   routes, wallet hardening, Demo Mode and Bun unit tests are retained.
3. **Backend:** the Member 5 JSON parser handling is applied to the canonical
   backend: malformed JSON returns 400 and oversized JSON returns 413 instead
   of being reported as a generic 503.
4. **Testing:** Member 5 QA harness, test reports, test cases, metrics,
   presentation source and recorded evidence are included. The QA browser
   selectors were replaced with smoke checks for the merged modular frontend.
5. **CI:** workflow now runs contract compile/tests, frontend build, frontend
   Bun unit tests, backend syntax check and the isolated Member 5 system QA.
6. **Deployment:** the Vercel SPA rewrite is retained; a Render Blueprint is
   added for the backend API, and Supabase setup is documented in
   `docs/CLOUD_DEPLOYMENT.md`.

## Important compatibility boundary

The active architecture is the milestone-based three-contract model:

- `MockUSDC.sol` — six-decimal valueless test token
- `Escrow.sol` — milestone orders, deadlines, settlement credits and withdrawals
- `DisputeResolution.sol` — dispute evidence and primary/backup arbitrator rulings

Do not reintroduce the older one-shot ETH `Escrow.sol` / `Dispute.sol` interfaces.
The active frontend expects the three contracts and their exact deployment
bindings. Backend and frontend environment variables must reference the same
deployment and chain.

## Verification status

This merge assembled the branch contents and reconciled the known interface
mismatches. It has **not** been fully re-executed in this environment after
merging. In particular, rerun the frontend Bun suite, frontend production
build, contract tests, backend/database harness and the new browser smoke tests
on the final merged tree. The recorded Member 5 report is historical evidence
for the source revision identified in its source manifest; its old browser
scenarios are not evidence for the newly merged modular frontend.

## Known limitations carried forward

- The project is an unaudited coursework/testnet prototype; MockUSDC has no
  monetary value.
- The backend index is a projection, not the source of truth; chain state is
  authoritative.
- Backend authentication, rate limiting, event replay/reorg handling and
  complete dispute/evidence indexing remain limitations documented in the
  existing technical materials.
- Real MetaMask extension acceptance, accessibility review, real user study,
  public-network timing and cloud restart validation remain separate gates.
