/* Rendering reads one cached trace. No numerical engine calls on inspection. */
import {TOKEN,WEIGHTS,R} from './demo-engine.js';
export {TOKEN};
export const CANDIDATE_COLOURS=['#1f3f5e','#5b86ae','#a87328','#b45c48'];
const NS='http://www.w3.org/2000/svg',q=(s,n)=>n.querySelector(s);
function el(tag,attrs={},text){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;}
function svg(host,w,h,label){const s=el('svg',{viewBox:`0 0 ${w} ${h}`,class:'viz-svg',role:'img','aria-label':label});host.replaceChildren(s);return s;}
function text(s,x,y,value,cls='viz-small',attrs={}){const n=el('text',{x,y,class:cls,...attrs},value);s.append(n);return n;}
const pct=p=>p>.999?'>99.9%':p>0&&p<.001?'<0.1%':`${(p*100).toFixed(1)}%`;
const signed=v=>v>=0?'#33628f':'#a87328';
function title(n,label){n.setAttribute('aria-label',label);n.dataset.tip=label;let t=n.querySelector('title');if(!t){t=el('title');n.append(t);}t.textContent=label;}
function tieLabel(state){return state.leaders.map(i=>TOKEN[i]).join(' = ');}
export function mountTask(host){const prompt=document.createElement('p'),target=document.createElement('p');prompt.className='task-prompt';target.className='task-answer';host.replaceChildren(prompt,target);return {update(run){prompt.textContent=run.task.prompt;target.textContent=`Correct answer: ${run.task.targetId} · ${run.task.path.join(' → ')}`;}};}
export function mountInitial(host){const s=svg(host,240,100,'Initial candidate probabilities');const bars=TOKEN.map((token,i)=>{text(s,0,19+i*23,token,'viz-token-small',{fill:CANDIDATE_COLOURS[i]});const b=el('rect',{x:25,y:9+i*23,width:0,height:10,fill:CANDIDATE_COLOURS[i],class:'initial-bar'});const value=text(s,237,19+i*23,'','viz-mono',{'text-anchor':'end'});s.append(b);return {b,value};});return {update(run){bars.forEach(({b,value},i)=>{b.setAttribute('width',155*run.initial.probabilities[i]);value.textContent=pct(run.initial.probabilities[i]);});host.setAttribute('aria-label',run.initial.leader===null?'Uniform initial distribution: no unique leader':`Initial prediction ${tieLabel(run.initial)}`);}};}
export function mountNetwork(host) {
 // Curved-link geometry and persistent width/colour updates closely adapt
 // TensorFlow Playground drawLink/updateWeightsUI (Google, Apache-2.0).
 // Horizontal gradient stops + token-linked hover adapt Transformer Explainer
 // Sankey.svelte createGradients/drawPath (Polo Club, MIT). See notices.
 const s=svg(host,660,290,'Shared 12-dimensional latent recurrence, signed readout contributions, and four actual output probabilities.');
 const defs=el('defs');s.append(defs);
 for(const [id,color] of [['positive','#33628f'],['negative','#a87328'],...CANDIDATE_COLOURS.map((c,i)=>['candidate-'+i,c])]){
  const grad=el('linearGradient',{id:'pg-grad-'+id,x1:'0%',y1:'0%',x2:'100%',y2:'0%'});
  for(const [offset,opacity] of [[0,.25],[45,.8],[70,1],[100,.6]])grad.append(el('stop',{offset:offset+'%','stop-color':color,'stop-opacity':opacity}));defs.append(grad);
 }
 const labels=[[8,'Input'],[80,'State'],[215,'Shared update'],[350,'Applied state'],[468,'Head'],[568,'Probability']];labels.forEach(([x,label])=>text(s,x,17,label,'network-stage'));
 const layer=el('g');s.append(layer);const edges=[];
 const pos=(i,x)=>({x:x+(i%2)*21,y:44+Math.floor(i/2)*25});
 const curve=(a,b)=>`M${a.x} ${a.y} C${(a.x+b.x)/2} ${a.y} ${(a.x+b.x)/2} ${b.y} ${b.x} ${b.y}`;
 function edge(a,b,from,to,kind='internal',path){const d=path??curve(a,b),base=el('path',{d,class:'network-edge '+kind,fill:'none','stroke-width':0}),flow=el('path',{d,class:'flow-edge '+kind,fill:'none','stroke-width':0});base.dataset.from=flow.dataset.from=from;base.dataset.to=flow.dataset.to=to;layer.append(base,flow);const e={base,flow,kind,from,to};edges.push(e);return e;}
 function set(e,value,label,probability=false){const mag=Math.abs(value),visible=probability?value>0:mag>=.015;e.base.dataset.value=value;e.flow.dataset.value=value;const width=visible?(probability?8*value:3.8*mag/(1+mag)):0;
  const color=probability?CANDIDATE_COLOURS[+e.to.slice(1)]:signed(value),gradient=probability?'candidate-'+e.to.slice(1):value>=0?'positive':'negative';
  e.base.setAttribute('stroke',color);e.base.setAttribute('stroke-width',width);e.base.style.opacity=visible?(probability?.15+.85*value:.15+.7*mag/(1+mag)):0;
  e.flow.setAttribute('stroke',`url(#pg-grad-${gradient})`);e.flow.setAttribute('stroke-width',width);e.flow.style.setProperty('--edge-opacity',visible?Math.min(1,.2+mag):0);title(e.base,label);
 }
 const internal=[];for(let to=0;to<12;to++)for(let from=0;from<12;from++){const a=pos(from,80),b=pos(to,225);internal.push({from,to,e:edge({x:a.x+16,y:a.y+8},{x:b.x,y:b.y+8},'h'+from,'d'+to)});}
 const external=Array.from({length:12},(_,i)=>{const b=pos(i,225);return edge({x:47,y:116},{x:b.x,y:b.y+8},'context','d'+i,'external');});
 const readouts=Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=>{const a=pos(8+j,355),b={x:480,y:53+i*37};const d=curve({x:a.x+16,y:a.y+8},b);const fixed=el('path',{d,fill:'none',stroke:signed(2*R[j][i]),'stroke-width':.65,'stroke-dasharray':'1 4',class:'fixed-weight',opacity:.06});title(fixed,`Fixed weight W_out[${i},${j}] = ${2*R[j][i]}`);layer.prepend(fixed);return edge({x:a.x+16,y:a.y+8},b,'a'+(8+j),'z'+i,'readout');}));
 const outputPaths=Array.from({length:4},(_,i)=>edge({x:498,y:53+i*37},{x:580,y:53+i*37},'z'+i,'p'+i,'probability'));
 const applied=edge({x:265,y:111},{x:351,y:111},'update','applied','applied-link');
 const feedback=edge({x:381,y:192},{x:95,y:193},'applied','hidden','feedback','M381 192 C424 251 62 251 95 193');
 const contextInput=Array(4).fill(0).map((_,i)=>({x:8+i%2*20,y:91+Math.floor(i/2)*23}));
 function tile(x,y,id){const n=el('rect',{x,y,width:16,height:16,rx:3,tabindex:0,class:'activation'});n.dataset.node=id;s.append(n);return n;}
 const before=Array.from({length:12},(_,i)=>{const a=pos(i,80);return tile(a.x,a.y,'h'+i);});
 const delta=Array.from({length:12},(_,i)=>{const a=pos(i,225);return tile(a.x,a.y,'d'+i);});
 const after=Array.from({length:12},(_,i)=>{const a=pos(i,355);return tile(a.x,a.y,'a'+i);});
 const context=contextInput.map(a=>tile(a.x,a.y,'context'));
 const logits=Array.from({length:4},(_,i)=>tile(480,45+i*37,'z'+i));
 const candidateLabels=TOKEN.map((token,i)=>{const group=el('g',{tabindex:0,class:'candidate-output','data-node':'p'+i,'data-candidate':i});group.append(el('rect',{x:577,y:40+i*37,width:81,height:26,fill:'transparent','pointer-events':'all'}));group.append(el('rect',{x:581,y:42+i*37,width:22,height:22,rx:4,fill:CANDIDATE_COLOURS[i],'fill-opacity':.08,stroke:CANDIDATE_COLOURS[i]}));group.append(el('text',{x:592,y:57+i*37,'text-anchor':'middle',class:'network-token',fill:CANDIDATE_COLOURS[i]},token));const value=el('text',{x:655,y:57+i*37,'text-anchor':'end',class:'network-value'},'');group.append(value);s.append(group);return {group,value};});
 const eta=text(s,309,97,'','network-value',{'text-anchor':'middle'});text(s,81,213,'12 components','network-small');text(s,221,253,'shared hidden-state feedback','network-small',{'text-anchor':'middle'});
 const status=text(s,8,281,'','network-small');let current=null;
 function fill(nodes,values,label){nodes.forEach((n,i)=>{const v=values[i];n.setAttribute('fill',signed(v));n.setAttribute('fill-opacity',Math.abs(v)/(1+Math.abs(v)));title(n,`${label} ${i+1}: ${v.toPrecision(9)}`);});}
 function highlight(event){const node=event.target.closest('[data-node]');if(!node)return;const id=node.dataset.node,matched=edges.filter(e=>e.from===id||e.to===id||(id.startsWith('p')&&e.to==='z'+id.slice(1))||(id.startsWith('a')&&e.kind==='feedback')||(id.startsWith('d')&&e.kind==='applied-link'));s.classList.add('is-highlighting');for(const e of edges){const on=matched.includes(e);e.base.classList.toggle('is-connected',on);e.flow.classList.toggle('is-connected',on);}}
 function clear(){s.classList.remove('is-highlighting');}
 s.addEventListener('pointerover',highlight);s.addEventListener('focusin',highlight);s.addEventListener('pointerout',e=>{if(!e.relatedTarget?.closest?.('[data-node]'))clear();});s.addEventListener('focusout',clear);s.addEventListener('pointerleave',clear);
 return {update(run,step){current=run.states[step];const pass=step>0?run.loops[step-1]:null;fill(before,pass?.before??current.hidden,'Input latent component');fill(delta,pass?.delta??Array(12).fill(0),'Proposed update component');fill(after,current.hidden,'Applied latent component');fill(context,R.map(row=>row.reduce((sum,v,i)=>sum+v*run.context.input[i],0)),'Encoded context');fill(logits,current.logits,'Readout logit');
 internal.forEach(({from,to,e})=>set(e,pass?.internals.contributions[to][from]??0,`Contribution h[${from}] to update[${to}]: ${pass?.internals.contributions[to][from]??0}`));external.forEach((e,i)=>set(e,pass?.internals.external[i]??0,`External context contribution ${i+1}: ${pass?.internals.external[i]??0}`));
 readouts.forEach((row,i)=>row.forEach((e,j)=>{const weight=2*R[j][i],value=weight*current.hidden[8+j];set(e,value,`Readout to ${TOKEN[i]}: W=${weight}, hidden=${current.hidden[8+j].toPrecision(9)}, W × hidden=${value.toPrecision(9)}`);}));
 outputPaths.forEach((e,i)=>{const p=current.probabilities[i];set(e,p,`${TOKEN[i]} probability ${p.toPrecision(12)}`,true);e.base.dataset.candidate=i;e.base.dataset.probability=p;candidateLabels[i].value.textContent=pct(p);title(candidateLabels[i].group,`${TOKEN[i]}: ${p.toPrecision(12)}; rank ${current.probabilities.filter(v=>v>p+1e-10).length+1}${i===run.task.targetIndex?'; correct target':''}. Signed readout contributions: ${readouts[i].map(e=>Number(e.base.dataset.value).toPrecision(7)).join(', ')}`);});
 set(applied,pass?.displacement??0,`Applied update norm ${pass?.displacement??0}`);set(feedback,pass?.displacement??0,`Hidden-state feedback; applied update norm ${pass?.displacement??0}`);
 eta.textContent=pass?`${pass.eta.toFixed(3).replace(/0+$/,'').replace(/\.$/,'')}×`:'initial';status.textContent=`${step===0?'Initial state':`Loop ${step}`} · uncertainty ${current.entropy.toFixed(3)} · applied displacement ${(pass?.displacement??0).toFixed(3)}`;
 host.dataset.step=step;host.dataset.updateActive=String(!!pass&&pass.displacement>1e-10);
 }};
}
export function mountOutput(host){host.innerHTML='<div class="out-head"><strong class="out-state"></strong><span class="out-verdict"></span></div><ol class="out-rows"></ol>';
 const rows=TOKEN.map((token,i)=>{const n=document.createElement('li');n.className='out-row';n.dataset.token=token;n.style.setProperty('--candidate',CANDIDATE_COLOURS[i]);n.innerHTML=`<span class="out-token">${token}</span><span class="out-bar"><span class="out-bar-fill" style="background:${CANDIDATE_COLOURS[i]}"></span></span><span class="out-prob"></span><span class="out-rank"></span><span class="out-flag"></span>`;q('.out-rows',host).append(n);return n;});
 return {update(run,step){const state=run.states[step];q('.out-state',host).textContent=step===0?'Initial state':`Inspecting loop ${step}`;q('.out-verdict',host).textContent=`${state.leader===null?'Tied prediction':`${tieLabel(state)} leads`} · target ${run.task.targetId}`;
 rows.forEach((row,i)=>{const p=state.probabilities[i],rank=state.probabilities.filter(v=>v>p+1e-10).length+1;row.dataset.probability=p;row.dataset.rank=rank;q('.out-prob',row).textContent=pct(p);q('.out-prob',row).title=`Actual probability ${p.toPrecision(12)}`;q('.out-bar-fill',row).style.width=`${p*100}%`;q('.out-rank',row).textContent=`#${rank}`;q('.out-flag',row).textContent=i===run.task.targetIndex?'Target':'';row.classList.toggle('is-leading',state.leaders.includes(i));});host.dataset.step=step;}};
}
export function mountTrajectory(host,{onInspect,onLeave,onPin}){
 // A fixed live legend avoids all endpoint-label collisions, including ties.
 const legend=document.createElement('div');legend.className='trajectory-legend';const items=TOKEN.map((token,i)=>{const item=document.createElement('span');item.style.setProperty('--candidate',CANDIDATE_COLOURS[i]);item.innerHTML=`<b>${token}</b><output></output>`;legend.append(item);return item;});
 const s=svg(host,500,250,'Four candidate probability curves on a fixed zero to 100 percent axis. Each dot is an actual recurrent step.');host.prepend(legend);
 let run=null,total=1;const x=i=>46+i*432/Math.max(1,total-1),y=p=>210-185*p;
 for(const p of [0,.25,.5,.75,1]){s.append(el('line',{x1:46,x2:478,y1:y(p),y2:y(p),stroke:'#e5e1d8'}));text(s,36,y(p)+4,`${p*100}%`,'chart-axis',{'text-anchor':'end'});}
 const paths=TOKEN.map((token,i)=>{const p=el('path',{fill:'none',stroke:CANDIDATE_COLOURS[i],'stroke-width':2.7,class:'trajectory-line','data-candidate':i,'vector-effect':'non-scaling-stroke'});s.append(p);return p;});
 const dots=TOKEN.map((_,i)=>Array.from({length:17},()=>{const c=el('circle',{r:3,fill:CANDIDATE_COLOURS[i]});s.append(c);return c;}));
 const cursor=el('line',{y1:20,y2:215,stroke:'#1b1d20','stroke-dasharray':'3 3'});s.append(cursor);
 const hits=Array.from({length:17},(_,i)=>{const label=text(s,0,235,i===0?'0':String(i),'chart-axis',{'text-anchor':'middle'});const rect=el('rect',{y:20,height:195,fill:'transparent',tabindex:0,role:'button','data-loop':i});rect.addEventListener('pointerenter',()=>onInspect(i));rect.addEventListener('focus',()=>onInspect(i));rect.addEventListener('click',()=>onPin(i));rect.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onPin(i);}if(e.key==='Escape'){rect.blur();onPin(null);}if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();hits[Math.max(0,Math.min(total-1,i+(e.key==='ArrowRight'?1:-1)))].rect.focus();}});s.append(rect);return {rect,label};});
 s.addEventListener('pointerleave',onLeave);s.addEventListener('focusout',e=>{if(!s.contains(e.relatedTarget))onLeave();});
 return {update(next){run=next;total=run.states.length;host.dataset.total=total;paths.forEach((path,i)=>{path.setAttribute('d',run.states.map((state,t)=>`${t?'L':'M'}${x(t)},${y(state.probabilities[i])}`).join(' '));path.dataset.finalProbability=run.states.at(-1).probabilities[i];});
 hits.forEach(({rect,label},i)=>{const show=i<total;rect.style.display=show?'':'none';label.style.display=show&&(total<=9||i%2===0||i===total-1)?'':'none';if(show){const left=total===1?46:i===0?46:(x(i-1)+x(i))/2,right=total===1?478:i===total-1?478:(x(i)+x(i+1))/2;rect.setAttribute('x',left);rect.setAttribute('width',right-left);label.setAttribute('x',x(i));title(rect,`Loop ${i}: ${TOKEN.map((t,j)=>`${t} ${pct(run.states[i].probabilities[j])}`).join(', ')}. Click to pin.`);}});
 dots.forEach((series,j)=>series.forEach((dot,i)=>{dot.style.display=i<total?'':'none';if(i<total){dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(run.states[i].probabilities[j]));}}));},inspect(step,pinned){cursor.setAttribute('x1',x(step));cursor.setAttribute('x2',x(step));host.dataset.step=step;items.forEach((item,i)=>{const p=run.states[step].probabilities[i];q('output',item).textContent=pct(p);item.dataset.probability=p;item.title=`${TOKEN[i]} actual probability ${p.toPrecision(12)}`;});hits.forEach(({rect},i)=>rect.setAttribute('aria-pressed',String(pinned===i)));}};
}
export function describeFocus(run,step){const state=run.states[step];return `${step===0?'Initial state':`Loop ${step} of ${run.params.loops}`} · ${state.leader===null?'No unique leading candidate':`${tieLabel(state)} leads`} · correct target ${run.task.targetId}.`;}
