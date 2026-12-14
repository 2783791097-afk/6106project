# Member 5 detailed test cases

Fixtures: fresh deployment of MockUSDC, Escrow and DisputeResolution; five distinct
local signers; unique PostgreSQL database; production Express server. Amounts
below are whole MockUSDC unless explicitly described as base units. All positive
transactions wait for receipts. `snapshot()` compares every persisted financial
and participant field against contract reads, then compares API detail/list and
direct SQL. Test source is `qa/system.test.cjs` and `qa/browser/marketplace.spec.cjs`.

| ID | Procedure and data | Expected result / acceptance criterion |
|---|---|---|
| M5-API-01 | Start all dependencies, reapply schema, GET health; try 0, -1, 01, fractional, alphabetic, SQL-like and 79-digit IDs using GET and POST; request max uint256 and uncreated 1; unknown path/method | Health 200 with status ok; malformed IDs 400; valid missing orders 404; unknown routes/methods 404; both tables have RLS enabled |
| M5-SYS-01 | Create 200/500/300 order; GET before sync; sync fabricated body; approve token, fund; submit/approve 0; submit/dispute 1; add same evidence from both parties; submit/approve 2; invalid 350/149 then valid primary 350/150 ruling; withdraw both | Before sync 404; all snapshots exact; attacker submission rejects; duplicate evidence/ruling reject; invalid split preserves case; case Open then Closed; 850/150 credits then zero; wallet deltas 850/150 and Escrow zero |
| M5-SYS-02 | Fund 10/20/30/40 order, submit 0/1/2, dispute 0/1; rule primary on 0; mine at case 1 switchAt; reject old primary; backup rules 12/8; claim expired review on 2; mine at item 3 dueAt and refund | Case 1 stays Open after case 0 closes; primary loses authority at switch; all allocations project correctly; late submission rejects; order settles without cross-case contamination |
| M5-DB-01 | Create max uint256 unfunded order in two items; sync six times concurrently; inject UPDATE trigger failure on second item; GET before/after failed sync; remove trigger; retry; insert orphan; delete own fixture parent and resync | Exact 78-digit numeric strings; one parent/two children; stable created_at; failed transaction returns 503 and no partial timestamp/state writes; retry works; FK rejects orphan; cascade removes only fixture children |
| M5-DB-02 | Seed 101 SQL-only list rows and newer foreign-chain/foreign-contract rows; GET list/detail; remove fixtures | Latest 100 in descending creation order; other deployments excluded; missing detail 404. SQL fixtures are never called confirmed chain records |
| M5-REC-01 | RPC bridge returns 503, then restores; reject connections and terminate sessions only on unique test DB while chain funds an order; restore DB, sync; restart backend; run backend with code-free token address then restore | Dependency failures return 503; original confirmed funding indexes after retry, no duplicate transaction; restart preserves indexed data; wrong deployment fails closed; correct deployment recovers |
| M5-API-02 | POST malformed JSON and >16 KiB JSON; recheck health | Correct target behavior is 400 and 413. Original generic middleware returned 503 for both; see defect report for disposition |
| M5-PERF-01 | GET health/list/detail using five warmups and 60 measured requests at 1,4,8 workers | Complete-response samples, nearest-rank P50/P95/P99, throughput and errors exported; all measured requests 200. No public-network capacity claim |
| M5-PERF-02 | Clone SQL order 1 and its milestones at additional sizes 0/50/100/1000, warm up five times and measure forty list requests with four workers; remove only clones | 4/54/104/1004 indexed rows; at most 100 returned; zero healthy-request errors; raw per-size samples retained. Fixtures do not represent new confirmed orders |
| M5-UI-01 | Start real Vite app with matching addresses and invoke Playwright | Browser suite exits successfully; this aggregate is not an additional distinct browser scenario |
| M5-UI-02 | Load with no injected wallet, query heading and labeled fields, capture screenshot | No page exceptions; title/form labels visible; connect and transaction buttons disabled; missing-wallet guidance visible |
| M5-UI-03 | Inject simulated chain ID 1 and request connection | Wrong-network feedback, transaction creation disabled |
| M5-UI-04 | Inject account-access rejection code 4001 | Request rejected feedback, no connection |
| M5-UI-05 | Real local connection; add to 10/remove to 1 milestones; malformed address; switch account and network | Limits disable correctly; validation stops request; account changes require reconnect; network changes disable writes |
| M5-UI-06 | UI creates/funds default order; freelancer submits all items; employer approves 0/2 and disputes 1, adds evidence; primary enters invalid then valid split; both withdraw | Receipt feedback contains actual hash; invalid split button disabled; final UI fully paid, indexed status Settled, three settled items, zero credits |
| M5-UI-07 | Create/fund while sync HTTP requests return 503; check confirmed funding and missing index, restore and retry; reject next wallet send; select uncreated ID | Retry indexes without increasing wallet send count; rejection leaves count unchanged; selecting another order immediately disables stale actions; missing order error visible |

Existing team coverage remains `contracts/test/{Deadlines,Disputes,Escrow,Invariant,Validation}.test.js`.
It includes exact -1/0/+1 boundaries, zero-backup authority and faulty tokens. Member
5 reruns these but does not count them as newly written system tests.

Manual gates: extension installation/permissions and transaction confirmation UI,
keyboard/screen-reader/contrast review, human task times and questionnaire, and
public Sepolia verification. Follow USER_TESTING.md; record Pending until executed.
