// Run only in an isolated checkout with locked dependencies installed.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
function run(command,args){
 const r=spawnSync(command,args,{stdio:"inherit",env:{...process.env,CI:"true",DPG_PAID_AI_ENABLED:"no",DPG_TIMESHEET_AI_ENABLED:"no",DPG_AGREEMENT_AI_ENABLED:"no",DPG_RECEIPT_AI_ENABLED:"no",DPG_RECEIPT_BATCH_AI_ENABLED:"no",DPG_RECEIPT_PDF_ENABLED:"no",DPG_RECEIPT_POSTING_ENABLED:"no"}});
 return r.status??1;
}
function list(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(join(dir,e.name)):[join(dir,e.name)]);}
const suites=[...list("src"),...list("scripts/agent-os")].filter(p=>p.endsWith(".test.mts")).sort();
if(!suites.length)throw Error("No standalone tests discovered.");
console.log("Acceptance baseline:",process.version);
const stages=[
 ["standalone policy tests",process.execPath,["--experimental-strip-types","--experimental-test-isolation=none","--test",...suites]],
 ["typecheck","bun",["run","typecheck"]],
 ["Vitest (includes disposable PGlite fixtures)","bun",["run","test"]],
 ["build","bun",["run","build"]]
];
const results=stages.map(([name,command,args])=>{console.log("\n=== "+name+" ===");return {name,exit:run(command,args)};});
console.log("\nAcceptance stage results (not native DB or browser acceptance):");console.table(results);
process.exitCode=results.some(r=>r.exit!==0)?1:0;
