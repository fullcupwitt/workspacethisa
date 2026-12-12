/* Three-way merge and JSON delta, independent of UI. */
(function(root){
'use strict';
const MISSING=Symbol('missing');
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const canonical=x=>JSON.stringify(x,(_,v)=>obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const eq=(a,b)=>a===b||(a!==MISSING&&b!==MISSING&&canonical(a)===canonical(b));
const keyed=x=>Array.isArray(x)&&x.every(v=>obj(v)&&typeof v.id==='string')&&new Set(x.map(v=>v.id)).size===x.length;
function merge(base,local,remote,prefer=''){const conflicts=[];
 function walk(b,l,r,path){
  if(eq(l,r))return l;if(eq(b,l))return r;if(eq(b,r))return l;
  if(obj(b)&&obj(l)&&obj(r)){const out=Object.create(null);for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){const get=o=>Object.hasOwn(o,k)?o[k]:MISSING;const v=walk(get(b),get(l),get(r),[...path,k]);if(v!==MISSING)out[k]=v;}return out;}
  if(keyed(b)&&keyed(l)&&keyed(r)&&['projects','tasks','subtasks','attachments'].includes(path.at(-1))){const maps=[b,l,r].map(a=>new Map(a.map(v=>[v.id,v])));const ids=new Set([...r.map(v=>v.id),...l.map(v=>v.id),...b.map(v=>v.id)]);const out=[];for(const id of ids){const vs=maps.map(m=>m.has(id)?m.get(id):MISSING);const v=walk(...vs,[...path,(vs[1]===MISSING?vs[2]:vs[1])?.name||id]);if(v!==MISSING)out.push(v);}return out;}
  conflicts.push({path:path.join(' / '),local:l===MISSING?'[ลบรายการ]':l,remote:r===MISSING?'[ลบรายการ]':r});return prefer==='remote'?r:l;
 }
 return {value:walk(base,local,remote,[]),conflicts};
}
// JSONB patch: preserve array order; send only changed fields/records, not full workspace.
function delta(a,b){const ops=[];function walk(x,y,p){if(eq(x,y))return;if(obj(x)&&obj(y)){for(const k of Object.keys(x))if(!Object.hasOwn(y,k))ops.push({op:'remove',path:[...p,k]});for(const k of Object.keys(y))if(!Object.hasOwn(x,k))ops.push({op:'set',path:[...p,k],value:y[k]});else walk(x[k],y[k],[...p,k]);return;}
 if(keyed(x)&&keyed(y)&&['projects','tasks','subtasks','attachments'].includes(p.at(-1))){const current=x.slice();for(let i=current.length-1;i>=0;i--)if(!y.some(v=>v.id===current[i].id)){ops.push({op:'remove',path:[...p,String(i)]});current.splice(i,1);}for(let i=0;i<y.length;i++){if(current[i]?.id===y[i].id){walk(current[i],y[i],[...p,String(i)]);current[i]=y[i];}else{const j=current.findIndex(v=>v.id===y[i].id);if(j>=0){ops.push({op:'remove',path:[...p,String(j)]});current.splice(j,1);} // insert only via append; if reordering, replace tail safely
 if(i<current.length){ops.push({op:'set',path:p,value:y});return;}ops.push({op:'set',path:[...p,String(i)],value:y[i]});current.push(y[i]);}}return;}
 ops.push({op:'set',path:p,value:y});}walk(a,b,[]);return ops;}
root.WorkspaceMerge={merge,delta,canonical,eq};if(typeof module!=='undefined')module.exports=root.WorkspaceMerge;
})(globalThis);
