import {compute,DEFAULTS,RELATIONS,TOKEN} from './demo-engine.js';
import {mountTask,mountInitial,mountNetwork,mountOutput,mountTrajectory,describeFocus} from './visualizations.js';
import {mountAnimation} from './animation.js';
const fresh=()=>({...DEFAULTS,alternatives:[1,1,1],etas:Array(16).fill(1)});
export function initPlayground(){
 const root=document.querySelector('#playground');if(!root)return;
 const $=id=>document.getElementById(id==='pg-initial'? 'pg-initial-choice':id);let s=fresh(),run=null,pin=null,focus=4,computations=0;
 const task=mountTask($('pg-task')),initial=mountInitial(document.getElementById('pg-initial')),network=mountNetwork($('pg-network')),output=mountOutput($('pg-output'));
 const motion=mountAnimation($('pg-network'));
 const trajectory=mountTrajectory($('pg-traj'),{onInspect:step=>inspect(step),onLeave:()=>inspect(pin??s.loops),onPin:step=>{pin=step;inspect(step??s.loops);}});
 const rows=Array.from({length:16},(_,t)=>{const row=document.createElement('div');row.className='eta-row';row.innerHTML=`<label for="pg-eta-${t}" class="eta-row-label">Loop ${t+1}</label><input type="range" id="pg-eta-${t}" min="0" max="3" step="0.025" value="1"><output for="pg-eta-${t}" class="eta-row-out">1×</output><button class="eta-row-reset" type="button" aria-label="Match loop ${t+1} to global size">↺</button>`;row.querySelector('input').addEventListener('input',e=>{s.etas[t]=+e.target.value;schedule();});row.querySelector('button').addEventListener('click',()=>{s.etas[t]=s.eta;schedule();});$('pg-eta-rows').append(row);return row;});
 function syncRows(){rows.forEach((row,t)=>{row.hidden=t>=s.loops;row.querySelector('input').value=s.etas[t];row.querySelector('output').textContent=`${s.etas[t].toFixed(3).replace(/0+$/,'').replace(/\.$/,'')}×`;row.classList.toggle('is-override',s.etas[t]!==s.eta);});}
 function inspect(step){if(!run)return;focus=Math.max(0,Math.min(step,run.states.length-1));network.update(run,focus);output.update(run,focus);trajectory.inspect(focus,pin);$('pg-focus').textContent=describeFocus(run,focus)+(pin===null?'':' Pinned.');$('pg-unpin').hidden=pin===null;root.dataset.focus=focus;}
 function recompute(){pin=null;try{run=compute(s);computations++;root.dataset.computations=computations;root.dataset.error='';$('pg-error').hidden=true;task.update(run);initial.update(run);trajectory.update(run);inspect(s.loops);$('pg-verdict').textContent=`After ${s.loops} loop${s.loops===1?'':'s'}: ${run.final.id}${run.final.index===null?' · tied prediction':run.final.correct?' · correct':' · incorrect'}; target ${run.task.targetId}.`;}catch(error){root.dataset.error=error.message;$('pg-error').textContent=`Unable to compute this run: ${error.message}`;$('pg-error').hidden=false;}}
 function schedule(){motion.schedule(()=>{sync();recompute();});}
 function sync(){for(const key of ['start','relations','initial'])$('pg-'+key).value=s[key];$('pg-confidence').value=s.confidence*100;$('pg-confidence-out').textContent=s.confidence===.25?'25% · no unique leader':`${Math.round(s.confidence*100)}%`;$('pg-loops').value=s.loops;$('pg-loops-out').textContent=s.loops;$('pg-eta').value=s.eta;$('pg-eta-out').textContent=`${s.eta.toFixed(3).replace(/0+$/,'').replace(/\.$/,'')}×`;root.querySelectorAll('[data-steps]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.steps===s.steps)));const others=TOKEN.filter((_,i)=>i!==s.initial);others.forEach((token,i)=>{$('pg-alt-label-'+i).textContent=`${token} relative share`;$('pg-alt-'+i).value=s.alternatives[i];});syncRows();}
 root.querySelectorAll('[data-steps]').forEach(b=>b.addEventListener('click',()=>{s.steps=+b.dataset.steps;schedule();}));
 for(const key of ['start','relations','initial'])$('pg-'+key).addEventListener('change',e=>{s[key]=+e.target.value;schedule();});
 for(const key of ['confidence','loops','eta'])$('pg-'+key).addEventListener('input',e=>{s[key]=+e.target.value/(key==='confidence'?100:1);if(key==='eta')s.etas.fill(s.eta);schedule();});
 for(let i=0;i<3;i++)$('pg-alt-'+i).addEventListener('input',e=>{s.alternatives[i]=+e.target.value;schedule();});
 $('pg-reset').addEventListener('click',()=>{s=fresh();pin=null;root.querySelectorAll('details').forEach(d=>d.open=false);schedule();});
 $('pg-unpin').addEventListener('click',()=>{pin=null;inspect(s.loops);});
 $('pg-replay').addEventListener('click',()=>motion.replay());
 root.addEventListener('change',()=>motion.settle());root.addEventListener('pointerup',()=>motion.settle());
 // One tooltip for both keyboard focus and pointing; SVG title is a fallback.
 const tip=$('pg-tooltip');function showTip(event){const n=event.target.closest('[data-tip]');if(!n)return;tip.textContent=n.dataset.tip;tip.hidden=false;const box=n.getBoundingClientRect();tip.style.left=`${Math.max(8,Math.min(innerWidth-280,box.left))}px`;tip.style.top=`${Math.max(8,Math.min(innerHeight-90,box.bottom+6))}px`;}
 root.addEventListener('focusin',showTip);root.addEventListener('pointerover',showTip);root.addEventListener('focusout',()=>tip.hidden=true);root.addEventListener('pointerout',()=>tip.hidden=true);
 sync();recompute();return {get run(){return run;},get focus(){return focus;},get computations(){return computations;},get animation(){return {phase:motion.phase,frames:motion.frames,pending:motion.pending};}};
}
