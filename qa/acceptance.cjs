// Same entry point from CMD, PowerShell and Linux; Docker readiness is a prerequisite.
const fs=require('node:fs');const path=require('node:path');const cp=require('node:child_process');
process.env.QA_RESULTS_DIR ||= 'qa/results/audit/run-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid;
const {root,output,write}=require('./lib.cjs');const {hash}=require('./evidence.cjs');
const presentation=path.join(output,'presentation');
const env={...process.env,QA_PRESENTATION_EVIDENCE_DIR:output,QA_PRESENTATION_DIR:presentation,
  QA_SLIDES_SOURCE:path.join(presentation,'slides.json'),QA_PPTX_OUTPUT:path.join(presentation,'MEMBER5_PRESENTATION.pptx')};
const state={startedAt:new Date().toISOString(),directory:path.relative(root,output).replaceAll('\\','/'),steps:[]};
const steps=[['baseline',['qa/baseline.cjs']],['tooling',['--test','--test-reporter=spec','qa/tooling.test.cjs']],
  ['system',['qa/run.cjs']],['reports',['qa/report.cjs']],['slides',['qa/presentation.cjs']],['powerpoint',['qa/pptx.cjs']]];
let failed=false;
for(const [name,args] of steps){
  const start=Date.now();console.log('Acceptance step: '+name);
  const result=cp.spawnSync(process.execPath,args,{cwd:root,env,encoding:'utf8',windowsHide:true,timeout:300000,maxBuffer:30*1024*1024});
  const log=(result.stdout||'')+(result.stderr||'');write(name+'-command.log',log);process.stdout.write(log);
  state.steps.push({name,command:'node '+args.join(' '),exitCode:result.status,signal:result.signal,error:result.error?.message,elapsedMs:Date.now()-start});
  if(result.status!==0){failed=true;break;}
}
if(!failed){
  const baseline=JSON.parse(fs.readFileSync(path.join(output,'baseline.json')));
  const system=JSON.parse(fs.readFileSync(path.join(output,'system-results.json')));
  const browser=JSON.parse(fs.readFileSync(path.join(output,'playwright.json')));
  const tooling=fs.readFileSync(path.join(output,'tooling-command.log'),'utf8');
  const count=field=>Number(tooling.match(new RegExp('(?:ℹ|#)\\s+'+field+'\\s+(\\d+)'))?.[1]||0);
  state.counts={contracts:baseline.results.find(r=>r.name==='existing-contract-tests').counts,
    tooling:{passed:count('pass'),failed:count('fail'),skipped:count('skipped')},
    system:{passed:system.filter(s=>s.status==='passed').length,failed:system.filter(s=>s.status==='failed').length,skipped:0},
    browser:{passed:browser.stats.expected,failed:browser.stats.unexpected,skipped:browser.stats.skipped}};
  state.countNote='The system count includes one browser launcher; do not add that launcher to browser leaf counts as an independent scenario.';
  write('tooling-results.json',state.counts.tooling);
}
state.finishedAt=new Date().toISOString();state.status=failed?'failed':'passed';write('acceptance.json',state);
const artifacts=[];
function collect(directory){for(const item of fs.readdirSync(directory,{withFileTypes:true})){
  const full=path.join(directory,item.name);if(item.isDirectory())collect(full);
  else if(item.isFile()&&full!==path.join(output,'evidence-manifest.json'))artifacts.push({path:path.relative(output,full).replaceAll('\\','/'),sha256:hash(fs.readFileSync(full))});
}}
collect(output);write('evidence-manifest.json',{generated:new Date().toISOString(),files:artifacts});
console.log('Acceptance evidence: '+state.directory);process.exitCode=failed?1:0;
