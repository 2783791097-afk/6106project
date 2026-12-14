// Rebuild audience-facing content from the actual recorded evidence.
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./lib.cjs');
const dir = path.resolve(root,process.env.QA_PRESENTATION_DIR || 'docs/member5');
const evidence = path.resolve(root,process.env.QA_PRESENTATION_EVIDENCE_DIR || 'qa/results/recorded');
if(!dir.startsWith(root+path.sep))throw Error('Presentation output must be inside the repository');
fs.mkdirSync(dir,{recursive:true});
const read = name => JSON.parse(fs.readFileSync(path.join(evidence,name),'utf8'));
const env = read('environment.json'); const system = read('system-results.json');
const browser = read('playwright.json'); const api = read('api-benchmark.json');
const baseline=read('baseline.json');
const contractLog=fs.readFileSync(path.join(evidence,'existing-contract-tests.log'),'utf8');
const contractPassed=Number(contractLog.match(/(\d+)\s+passing/)?.[1]||0);
const compiled=baseline.results.find(r=>r.name==='compile')?.compiledFiles || Number(fs.readFileSync(path.join(evidence,'compile.log'),'utf8').match(/Compiled (\d+) Solidity files/)?.[1]||0);
if(!contractPassed || !compiled || baseline.results.some(r=>r.exitCode!==0) || !system.length || system.some(r=>r.status!=='passed') || browser.stats.unexpected || browser.stats.skipped)throw Error('Presentation evidence is incomplete or failed');
const gas = read('gas-summary.json'); const scaling = read('retrieval-scalability.json');
const orderPerf = api.rows.filter(r=>r.route==='/api/orders');
const table = (headers,rows) => ({ headers, rows });
const slides = [
  { title: 'TrustMilestone', subtitle: 'SC6106 Enterprise Financial DApp',
    lines: ['Milestone escrow marketplace', 'Member 5 system verification and evaluation'],
    notes: ['Our question is whether confirmed escrow outcomes remain correct and understandable across the application.'],
    sources: ['README.md and docs/PROJECT_SCOPE.md'] },
  { title: 'Payment commitment before delivery',
    lines: ['Employers need evidence of acceptable work before releasing payment.',
      'Freelancers need proof that the agreed budget is available.',
      'Disagreements about quality and deadlines can delay settlement.'],
    notes: ['Frame this as the design problem. We have not measured marketplace demand or reductions in fraud.'],
    sources: ['docs/PROJECT_SCOPE.md'] },
  { title: 'A deposit supports independent milestones',
    lines: ['The employer deposits the full MockUSDC budget once.',
      'Each milestone can settle through approval, timeout or arbitration.',
      'Settlement creates credit. Each party withdraws their own tokens.',
      'MockUSDC is a demonstration token with no monetary value.'],
    notes: ['Explain the distinction between allocation and token receipt before showing the workflow.'],
    sources: ['contracts/INTERFACE.md and Escrow.sol'] },
  { title: 'Financial state stays on chain',
    diagram: ['React UI and injected wallet', 'MockUSDC / Escrow / DisputeResolution', 'Express API', 'PostgreSQL snapshots'],
    lines: ['Wallet signatures authorize transactions.', 'The API verifies deployed code and contract bindings before indexing.'],
    notes: ['Show the UI-to-wallet transaction path and separate API projection path. The frontend reads order state directly from contracts.'],
    sources: ['docs/ARCHITECTURE.md, frontend/src/App.jsx, backend/src/server.js'] },
  { title: 'The 1000-token acceptance workflow',
    table: table(['Milestone', 'Decision', 'Freelancer', 'Employer'], [
      ['200', 'Approval', '200', '0'], ['500', 'Arbitration', '350', '150'],
      ['300', 'Approval', '300', '0'], ['1000 total', 'Final allocation', '850', '150'] ]),
    notes: ['Walk through the table. The disputed item freezes independently while another item can settle. The system test checks wallet deltas after both withdrawals.'],
    sources: ['qa/system.test.cjs M5-SYS-01 and recorded transactions.json'] },
  { title: 'Arbitration enforces authority and totals',
    lines: ['Parties submit evidence digests while the case is open.',
      'A ruling must allocate exactly the disputed milestone amount.',
      'The primary rules before switchAt. A configured backup rules from that time.',
      'With no backup, the primary remains eligible indefinitely.'],
    notes: ['An inactive final arbitrator can leave a dispute frozen. A hash does not prove that work is satisfactory.'],
    sources: ['contracts/DisputeResolution.sol and contracts/INTERFACE.md'] },
  { title: 'Verify each application boundary',
    lines: ['Compare confirmed contract fields with HTTP responses and direct SQL.',
      'Inject faults only into a unique local test database and RPC bridge.',
      'Exercise the production UI in Chromium with a local wallet adapter.',
      'Retain raw samples, receipts, source digests and failure evidence.'],
    notes: ['The adapter forwards real local transactions. Wrong-network and rejection cases are simulated. Actual MetaMask UI acceptance remains manual.'],
    sources: ['qa/harness.cjs, qa/assert-snapshot.cjs, qa/browser/marketplace.spec.cjs'] },
  { title: 'Verified local test results',
    table: table(['Evidence', 'Executed result'], [
      ['Existing team contract tests', `${contractPassed} passed`], ['Solidity compilation', `${compiled} files, version 0.8.24`],
      ['Member 5 system checks', `${system.filter(r=>r.status==='passed').length}/${system.length} passed`],
      ['Browser scenarios', `${browser.stats.expected} passed`],
      ['Client JSON errors', '400 invalid JSON, 413 oversized body'] ]),
    notes: ['Do not count the browser aggregate twice. The original parser returned 503. The defect reproduction remains archived alongside the corrected regression result.'],
    sources: ['docs/member5/TEST_REPORT.md and qa/results/recorded/source-manifest.json'] },
  { title: 'Local API latency and retrieval',
    table: table(['List workers', 'P50 ms', 'P95 ms', 'P99 ms', 'Requests/s'],orderPerf.map(r=>[
      String(r.concurrency),r.p50Ms.toFixed(1),r.p95Ms.toFixed(1),r.p99Ms.toFixed(1),r.throughputRps.toFixed(1)])),
    lines: [`${api.rows[0].requests} measured requests per cell. ${api.rows.reduce((n,r)=>n+r.errors,0)} errors across ${api.samples.length} API requests.`,
      `Retrieval also tested ${scaling.rows.at(-1).indexedOrders} indexed rows. The response remains capped at 100.`],
    notes: ['All services share a local Windows host. SQL scaling rows are synthetic index fixtures. Short closed-loop cells do not establish production capacity or Ethereum performance.'],
    sources: ['qa/results/recorded/api-benchmark.json and retrieval-scalability.json'] },
  { title: 'Gas depends on transaction state',
    table: table(['Call', 'Samples', 'Min gas', 'Max gas'], ['createOrder','fund','submit','raiseDispute','rule.primary','withdraw.freelancer'].map(label=>{
      const r=gas.transactions.find(r=>r.label===label); return [label,String(r.n),String(r.minGas),String(r.maxGas)]; })),
    lines: ['Receipt gas comes from actual local transactions.', 'Local send-to-receipt times measure Hardhat automining.'],
    notes: ['Use the full report for exact receipt hashes and time definitions. No public testnet confirmation times were measured by Member 5.'],
    sources: ['qa/results/recorded/transactions.json and gas-summary.json'] },
  { title: 'Usability needs observed user tasks',
    lines: ['Employers inspect funding and approve deliveries.', 'Freelancers distinguish earned credit from withdrawn tokens.',
      'Arbitrators understand evidence, eligibility and the exact split.',
      'The study procedure and questionnaire are ready. No participant sessions have run.'],
    notes: ['Proposed pilot metrics are unaided completion, task time, errors and 1-5 feedback. Do not imply stakeholder satisfaction from automated tests.'],
    sources: ['docs/member5/USER_TESTING.md'] },
  { title: 'Remaining release gates',
    lines: ['Execute actual MetaMask and accessibility acceptance.',
      'Observe users and validate public deployment separately.',
      'Add replay and reorganization recovery, pagination and deployment hardening.',
      'Address inactive final arbitrators and evidence retention before practical adoption.'],
    notes: ['Close by distinguishing the verified local mechanism from production readiness. The 10-minute live script supplies fallback steps when a dependency is unavailable.'],
    sources: ['docs/member5/BUG_REPORT.md, USER_TESTING.md and DEMO_SCRIPT.md'] }
];
const evidenceRef=path.relative(root,evidence).replaceAll('\\','/');
for(const slide of slides)slide.sources=slide.sources.map(source=>source.replaceAll('qa/results/recorded',evidenceRef).replace('recorded transactions.json',evidenceRef+'/transactions.json')
  .replace('docs/member5/TEST_REPORT.md',evidenceRef+'/reports/TEST_REPORT.md'));
const deck = { title:'TrustMilestone', date: env.timestamp.slice(0,10), sourceCommit: read('source-manifest.json').testedCommit,
  evidenceDirectory:evidenceRef, aspectRatio:'16:9', font:'Arial', slides };
fs.writeFileSync(path.join(dir,'slides.json'),JSON.stringify(deck,null,2)+'\n');
const md = '# Complete English presentation content\n\n'+slides.map((s,i)=>`## Slide ${i+1}: ${s.title}\n\n${s.subtitle||''}\n\n${(s.lines||[]).map(l=>'- '+l).join('\n')}\n\n${s.diagram?'Architecture nodes: '+s.diagram.join(', '):''}\n\n${s.table?'| '+s.table.headers.join(' | ')+' |\n| '+s.table.headers.map(()=>'---').join(' | ')+' |\n'+s.table.rows.map(r=>'| '+r.join(' | ')+' |').join('\n'):''}\n\nSpeaker notes: ${s.notes.join(' ')}\n\nSources: ${s.sources.join('; ')}\n`).join('\n');
fs.writeFileSync(path.join(dir,'PRESENTATION.md'),md);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const html= `<!doctype html><html lang="en"><meta charset="utf-8"><title>TrustMilestone presentation</title><style>
*{box-sizing:border-box}body{margin:0;background:#dce3e9;color:#122b46;font-family:Arial,sans-serif}section{width:1280px;height:720px;background:white;padding:55px 65px;margin:24px auto;position:relative;overflow:hidden;page-break-after:always}h1{font-size:56px;margin:0 0 35px}h2{font-size:40px;margin:0 0 30px}p,li{font-size:27px;line-height:1.45}li{margin-bottom:20px}table{width:100%;border-collapse:collapse;font-size:25px;margin:20px 0}th{text-align:left;background:#122b46;color:white}td,th{padding:13px;border-bottom:1px solid #dce3e9}td:not(:first-child){text-align:right}footer{position:absolute;bottom:25px;left:65px;right:65px;font-size:14px;color:#5f6c79}.cover{background:#122b46;color:white;padding-top:150px}.diagram{display:grid;grid-template-columns:repeat(3,1fr);gap:35px;margin:45px 0}.diagram div{padding:25px 15px;border:2px solid #126d87;font-size:24px;text-align:center}a{color:inherit}.notes{display:none}@media print{body{background:white}section{margin:0;width:100vw;height:56.25vw}@page{size:landscape;margin:0}}
</style>`+slides.map((s,i)=>`<section id="slide-${i+1}" class="${i===0?'cover':''}"><${i===0?'h1':'h2'}>${esc(s.title)}</${i===0?'h1':'h2'}>${s.subtitle?'<p>'+esc(s.subtitle)+'</p>':''}${s.diagram?'<div class="diagram">'+s.diagram.map(x=>'<div>'+esc(x)+'</div>').join('')+'</div>':''}${s.table?'<table><tr>'+s.table.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr>'+s.table.rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table>':''}${s.lines?'<ul>'+s.lines.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>':''}<footer>${i===0?esc(deck.date):esc(s.sources.join(' / '))+'<span style="float:right">'+(i+1)+'</span>'}</footer><aside class="notes">${esc(s.notes.join(' '))}</aside></section>`).join('')+'<script>let n=0;document.addEventListener("keydown",e=>{if(e.key==="ArrowRight"||e.key===" ")n=Math.min(n+1,11);else if(e.key==="ArrowLeft")n=Math.max(0,n-1);else return;document.querySelectorAll("section")[n].scrollIntoView();e.preventDefault()})</script></html>';
fs.writeFileSync(path.join(dir,'presentation.html'),html);
console.log('12-slide JSON, Markdown and HTML presentation generated from recorded evidence');
