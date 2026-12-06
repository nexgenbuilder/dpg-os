import assert from "node:assert/strict";
import {existsSync,readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
const read=p=>readFileSync(p,"utf8");
const pkg=JSON.parse(read("package.json"));
const lock=JSON.parse(read("bun.lock").replace(/,(\s*[}\]])/g,"$1"));
assert.equal(pkg.name,"dpg-os");
assert.equal(lock.workspaces[""].name,pkg.name);
for(const key of ["dependencies","devDependencies"])assert.deepEqual(lock.workspaces[""][key],pkg[key]);
for(const [name,entry] of Object.entries(lock.packages)){
 assert.ok(!/lovable/i.test(name),"Editor package: "+name);
 assert.ok(Array.isArray(entry),"Invalid lock entry: "+name);
 assert.ok(entry[1]===""||typeof entry[1]==="string"&&entry[1].startsWith("https://registry.npmjs.org/"),"Nonpublic package origin: "+name);
}
for(const path of ["package.json","bun.lock","bunfig.toml","vite.config.ts","AGENTS.md"])assert.ok(!/lovable/i.test(read(path)),"Editor integration in "+path);
assert.equal(existsSync(".lovable"),false);
assert.equal(existsSync("src/lib/lovable-error-reporting.ts"),false);
assert.match(read("supabase/config.toml"),/^project_id = "dpg-os"$/m);
function scan(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())scan(p);else if(/\.[cm]?[jt]sx?$/.test(p))assert.ok(!/reportLovableError|lovable-error-reporting|__lovableEvents|__lovableReportRuntimeError|@lovable\.dev\/vite-tanstack-config/.test(read(p)),"Editor integration reference: "+p);}}
scan("src");
console.log("Independent build/editor boundary checks passed. Runtime provider replacement and full build acceptance are separate gates.");
