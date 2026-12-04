export type AllocationReceipt={items:readonly {lineTotal:string|null}[];tax:string|null;discount:string|null;otherCharges:string|null;total:string|null};
export type LineAssignment={line:number;project_id:string|null};
function cents(value:string|null){
 if(value===null||!(/^-?\d{1,9}(\.\d{1,2})?$/).test(value))throw Error("Review every printed amount first.");
 const [whole,fraction=""]=value.replace(/^-/ ,"").split(".");
 return (value.startsWith("-")?-1:1)*(Number(whole)*100+Number(fraction.padEnd(2,"0")));
}
/** Largest remainder, ties resolved by original line index. Positive line
 * values are the weights; returns/zero lines retain their own printed amount.
 * BigInt avoids precision loss with large amounts. */
export function distributeCents(amount:number,weights:readonly number[]){
 if(!Number.isSafeInteger(amount)||weights.some(w=>!Number.isSafeInteger(w)||w<0))throw Error("Invalid allocation amounts.");
 const denominator=weights.reduce((s,w)=>s+BigInt(w),0n);
 if(denominator===0n){if(amount!==0)throw Error("No positive purchase lines for shared charges.");return weights.map(()=>0);}
 const magnitude=BigInt(Math.abs(amount));
 const shares=weights.map((w,i)=>{const n=magnitude*BigInt(w);return {i,base:Number(n/denominator),remainder:n%denominator};});
 const residual=Math.abs(amount)-shares.reduce((s,x)=>s+x.base,0);
 const ranked=[...shares].sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1);
 for(let i=0;i<residual;i++)ranked[i]!.base++;
 return shares.map(s=>s.base*(amount<0?-1:1)||0);
}
export function allocateReceipt(receipt:AllocationReceipt,assignments:readonly LineAssignment[]){
 if(receipt.items.length<1||receipt.items.length>200||assignments.length!==receipt.items.length)throw Error("Assign every receipt line exactly once.");
 const byLine=new Map<number,string|null>();
 for(const a of assignments){if(!Number.isInteger(a.line)||a.line<0||a.line>=receipt.items.length||byLine.has(a.line)||!(a.project_id===null||typeof a.project_id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a.project_id)))throw Error("Invalid line or project assignment.");byLine.set(a.line,a.project_id?.toLowerCase()??null);}
 const base=receipt.items.map(i=>cents(i.lineTotal)),tax=cents(receipt.tax),discount=cents(receipt.discount),other=cents(receipt.otherCharges),total=cents(receipt.total);
 if(total<=0||discount<0||base.reduce((s,n)=>s+n,0)+tax-discount+other!==total)throw Error("Receipt totals do not reconcile.");
 const weights=base.map(n=>Math.max(0,n)),taxes=distributeCents(tax,weights),discounts=distributeCents(discount,weights),others=distributeCents(other,weights);
 const lines=base.map((lineCents,line)=>({line,project_id:byLine.get(line)!,lineCents,taxCents:taxes[line]!,discountCents:discounts[line]!,otherCents:others[line]!,totalCents:lineCents+taxes[line]!-discounts[line]!+others[line]!}));
 const projects=new Map<string|null,number>();for(const l of lines)projects.set(l.project_id,(projects.get(l.project_id)??0)+l.totalCents);
 return {lines,projects:[...projects].map(([project_id,totalCents])=>({project_id,totalCents})),totalCents:total};
}
