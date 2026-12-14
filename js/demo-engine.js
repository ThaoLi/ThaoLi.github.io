/* A fixed 12-dimensional, hand-designed latent recurrence. No training, target
 * injection, score renormalisation or prerecorded output trajectories.
 * See MODEL.md for the circuit, weights, calibration and stability bound. */
export const CANDIDATES = ['A','B','C','D'].map((id,index)=>({id,index}));
export const TOKEN = CANDIDATES.map(c=>c.id);
export const LIMITS = {steps:{min:1,max:3,step:1},loops:{min:0,max:16,step:1},eta:{min:0,max:3,step:.025},confidence:{min:.25,max:.99,step:.01}};
export const DEFAULTS = {steps:2,start:0,relations:0,initial:0,confidence:.65,loops:4,eta:1,alternatives:[1,1,1]};
// Each context is an explicit directed relation cycle, not an outcome preset.
export const RELATIONS = [[1,2,3,0],[2,0,3,1],[3,2,0,1]];
export const R = [[1,1,1,1],[1,-1,1,-1],[1,1,-1,-1],[1,-1,-1,1]].map(row=>row.map(x=>x/2));
export const WEIGHTS = Object.freeze({leak:.55,memory:.15,feedback:.55,rotation:.20,context:.65,readout:2});
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const norm=a=>Math.hypot(...a);
export const encode=a=>R.map(row=>dot(row,a));
export const decode=a=>R[0].map((_,i)=>R.reduce((s,row,j)=>s+row[i]*a[j],0));
export const softmax=z=>{const m=Math.max(...z),e=z.map(x=>Math.exp(x-m)),s=e.reduce((a,b)=>a+b,0);return e.map(x=>x/s);};
export const normalisedEntropy=p=>-p.reduce((s,v)=>s+(v>0?v*Math.log(v):0),0)/Math.log(4);
export const rankingOf=p=>p.map((_,i)=>i).sort((a,b)=>p[b]-p[a]||a-b);
export const leadersOf=p=>{const m=Math.max(...p);return p.map((v,i)=>m-v<1e-10?i:-1).filter(i=>i>=0);};
export const leaderOf=p=>{const l=leadersOf(p);return l.length===1?l[0]:null;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const index=v=>clamp(Math.round(Number(v)||0),0,3);
export function makeContext(params={}) {
 const steps=clamp(Math.round(params.steps??DEFAULTS.steps),1,3), start=index(params.start??DEFAULTS.start);
 const relationIndex=clamp(Math.round(params.relations??0),0,RELATIONS.length-1);
 return {steps,start,relationIndex,edges:RELATIONS[relationIndex].slice(),input:TOKEN.map((_,i)=>i===start?1:0)};
}
// The evaluator is separate. sharedUpdate never receives this object or target.
export function solveTask(contextOrSteps) {
 const c=typeof contextOrSteps==='number'?makeContext({steps:contextOrSteps}):contextOrSteps;
 let cursor=c.start;const path=[cursor];for(let i=0;i<c.steps;i++){cursor=c.edges[cursor];path.push(cursor);}
 return {...c,startId:TOKEN[c.start],targetIndex:cursor,targetId:TOKEN[cursor],path:path.map(i=>TOKEN[i]),prompt:`Starting at ${TOKEN[c.start]}, follow ${c.steps} relationship${c.steps===1?'':'s'}. Which token do you reach?`};
}
export function initialDistribution(confidence,initial=0,alternatives=[1,1,1]) {
 const p=clamp(confidence,.25,.99),j=index(initial);if(p===.25)return [.25,.25,.25,.25];
 // Blend equal residual shares toward requested relative weights, stopping at
 // the feasible boundary so the selected candidate remains a co-leader.
 const a=alternatives.map(x=>Math.max(.001,Number(x)||.001)),sum=a.reduce((s,x)=>s+x,0);
 const equal=(1-p)/3,requested=a.map(x=>(1-p)*x/sum);
 let blend=1;requested.forEach(v=>{if(v>p)blend=Math.min(blend,(p-equal)/(v-equal));});
 const rest=requested.map(v=>equal+blend*(v-equal));let k=0;
 return TOKEN.map((_,i)=>i===j?p:rest[k++]);
}
export function initialState(p) {
 const log=p.map(Math.log),mean=log.reduce((s,v)=>s+v,0)/4;
 // W_out = 2 R^T on the last latent bank. R is orthonormal, so this
 // right inverse realises every strictly positive feasible initial distribution.
 return [...Array(8).fill(0),...encode(log.map(x=>(x-mean)/WEIGHTS.readout))];
}
export function readout(h) {return decode(h.slice(8)).map(x=>WEIGHTS.readout*x);}
function transport(a,edges){const b=[0,0,0,0];a.forEach((v,i)=>b[edges[i]]+=v);return b;}
export function sharedUpdate(h,c) {
 const w=WEIGHTS,u=decode(h.slice(0,4)),v=decode(h.slice(4,8)),q=h.slice(8);
 const first=transport(c.input,c.edges),second=transport(u,c.edges);
 // Instruction depth chooses a message source, NOT a supplied answer. The
 // deeper banks must be constructed from current recurrent memory.
 const source=c.steps===1?c.input:c.steps===2?u:v;
 const message=encode(transport(source,c.edges));
 const activation=q.map(Math.tanh);
 // Context-conditioned skew coupling: R (T - T^T) R^T tanh(q).
 // Input relations are permutations, so their inverse implements T^T.
 const decodedActivation=decode(activation);
 const inverseEdges=Array(4);c.edges.forEach((destination,source)=>{inverseEdges[destination]=source;});
 const forward=transport(decodedActivation,c.edges),backward=transport(decodedActivation,inverseEdges);
 const rotated=encode(forward.map((value,i)=>value-backward[i]));
 const du=encode(first.map((x,i)=>w.memory*(x-u[i])));
 const dv=encode(second.map((x,i)=>w.memory*(x-v[i])));
 const dq=q.map((x,i)=>-w.leak*x+w.feedback*activation[i]+w.rotation*rotated[i]+w.context*message[i]);
 const delta=[...du,...dv,...dq];
 const matrix=R.map((_,i)=>R.map((_,j)=>dot(R[i],transport(R[j],c.edges))));
 const rotationMatrix=matrix.map((row,i)=>row.map((value,j)=>value-matrix[j][i]));
 const contributions=Array.from({length:12},()=>Array(12).fill(0));
 for(let i=0;i<4;i++) {
  contributions[i][i]=-w.memory*h[i];
  contributions[4+i][4+i]=-w.memory*h[4+i];
  for(let j=0;j<4;j++)contributions[4+i][j]+=w.memory*matrix[i][j]*h[j];
  contributions[8+i][8+i]=-w.leak*q[i]+w.feedback*activation[i];
  for(let j=0;j<4;j++)contributions[8+i][8+j]+=w.rotation*rotationMatrix[i][j]*activation[j];
  if(c.steps>1)for(let j=0;j<4;j++)contributions[8+i][(c.steps===2?0:4)+j]+=w.context*matrix[i][j]*h[(c.steps===2?0:4)+j];
 }
 const external=[...encode(first).map(x=>w.memory*x),...Array(4).fill(0),...message.map(x=>c.steps===1?w.context*x:0)];
 return {delta,contributions,external,activation,message,rotated,rotationMatrix,contextVector:encode(c.input),memoryInput:encode(first),memoryNext:encode(second)};
}
function snapshot(h) {
 const logits=readout(h),probabilities=softmax(logits),ranking=rankingOf(probabilities),leaders=leadersOf(probabilities);
 return {hidden:h.slice(),logits,probabilities,ranking,leaders,leader:leaders.length===1?leaders[0]:null,entropy:normalisedEntropy(probabilities),stateNorm:norm(h)};
}
export function describeLeaders(states) {
 const label=s=>s.leaders.map(i=>TOKEN[i]).join(' = '),seq=states.map(label),changes=[];
 for(let i=1;i<seq.length;i++)if(seq[i]!==seq[i-1])changes.push(i);
 const final=seq.at(-1);let emerged=seq.length-1;while(emerged>0&&seq[emerged-1]===final)emerged--;
 return {sequence:seq,changes,finalEmergence:emerged,text:changes.length?`${seq.join(' → ')}. ${changes.length} leader-set change${changes.length===1?'':'s'}; final ${final} holds from loop ${emerged}.`:`${final} ${states[0].leaders.length===1?'leads':'tie'} throughout ${states.length-1} updates.`};
}
export function computeRun(params={}) {
 const c=makeContext(params),loops=clamp(Math.round(params.loops??DEFAULTS.loops),0,16),confidence=clamp(params.confidence??DEFAULTS.confidence,.25,.99);
 const initialIndex=index(params.initial??DEFAULTS.initial),alternatives=params.alternatives??DEFAULTS.alternatives;
 const etas=Array.from({length:loops},(_,i)=>clamp(Number(params.etas?.[i]??params.eta??1),0,3));
 const requested=initialDistribution(confidence,initialIndex,alternatives);let h=initialState(requested);
 const initial=snapshot(h),trace=[];
 for(let t=0;t<loops;t++) {
  const before=h.slice(),internals=sharedUpdate(before,c),delta=internals.delta,eta=etas[t],applied=delta.map(x=>eta*x);
  h=before.map((x,i)=>eta===0?x:x+applied[i]);
  if(!h.every(Number.isFinite))throw new Error('The recurrent state became non-finite.');
  trace.push({...snapshot(h),loop:t+1,eta,before,delta,applied,proposed:before.map((x,i)=>x+delta[i]),internals,displacement:norm(applied)});
 }
 const task=solveTask(c),states=[initial,...trace],last=states.at(-1);
 return {source:'Hand-designed latent recurrent network',version:3,context:c,task,params:{steps:c.steps,start:c.start,relations:c.relationIndex,loops,confidence,initial:initialIndex,alternatives:[...alternatives],etas},candidates:CANDIDATES,initial,loops:trace,states,weights:WEIGHTS,final:{index:last.leader,id:last.leader===null?'Tie':TOKEN[last.leader],correct:last.leader===task.targetIndex,probability:Math.max(...last.probabilities)},leaders:describeLeaders(states),calibrationError:Math.max(...requested.map((p,i)=>Math.abs(p-initial.probabilities[i])))};
}
// A replacement backend must synchronously return this documented trace schema.
// Errors are surfaced, never silently replaced by illustrative output.
let backend=null;
export function installBackend(fn){backend=typeof fn==='function'?fn:null;}
export function compute(params){const fn=backend??globalThis.LOOPLM_BACKEND;const run=fn?fn(params):computeRun(params);if(!run?.states||run.version!==3)throw new Error('Backend must return a version 3 trace.');return run;}
