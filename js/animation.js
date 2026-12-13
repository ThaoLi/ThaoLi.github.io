/* Illustrative flow order, never an execution-time measurement. */
export function mountAnimation(host,paths) {
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let visible=false,frame=0;
 const svg=host.querySelector('svg');
 const pulses=paths.map(path=>{const n=document.createElementNS('http://www.w3.org/2000/svg','circle');n.setAttribute('r','3');n.setAttribute('class','flow-pulse');n.style.display='none';svg.append(n);return {path,node:n};});
 function stop(){cancelAnimationFrame(frame);frame=0;pulses.forEach(p=>p.node.style.display='none');host.classList.remove('is-replaying');}
 const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible)stop();});observer.observe(host);
 reduced.addEventListener('change',stop);
 function replay(active=true){stop();if(!active||!visible||reduced.matches)return;host.classList.add('is-replaying');const start=performance.now();
  function tick(now){const t=(now-start)/1100;pulses.forEach((p,i)=>{const progress=t*2.2-i*.38;if(progress<0||progress>1){p.node.style.display='none';return;}const point=p.path.getPointAtLength(p.path.getTotalLength()*progress);p.node.setAttribute('cx',point.x);p.node.setAttribute('cy',point.y);p.node.style.display='';});if(t<1.1)frame=requestAnimationFrame(tick);else stop();}frame=requestAnimationFrame(tick);
 }
 return {replay,stop};
}
