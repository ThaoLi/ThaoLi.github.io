/* V0.3.1 adaptation of TensorFlow Playground updateWeightsUI's persistent
 * stroke-dashoffset phase (Copyright 2016 Google Inc., Apache-2.0).
 * See THIRD_PARTY_NOTICES.md and licenses/. No travelling particles.
 * One scheduler coalesces numerical jobs and drives all SVG flow paths. */
export function mountAnimation(host) {
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let visible=false,frame=0,pending=null,deadline=0,phase=0,last=0,frames=0;
 function request(){if(!frame)frame=requestAnimationFrame(tick);}
 function setActive(active,fade=0){host.dataset.flowActive=String(active);host.style.setProperty('--flow-opacity',fade);}
 function tick(now){
  frame=0;
  const job=pending;pending=null;if(job)job();
  const active=visible&&!reduced.matches&&host.dataset.updateActive==='true'&&now<deadline;
  if(active){if(last)phase+=(now-last)*.04;last=now;frames++;host.style.setProperty('--flow-phase',`${-phase}px`);host.dataset.flowPhase=phase.toFixed(3);setActive(true,Math.min(1,(deadline-now)/220));}
  else {last=0;setActive(false);}
  if(pending||active)request();
 }
 function schedule(job){pending=job;deadline=performance.now()+700;request();}
 function replay(){deadline=performance.now()+1000;request();}
 function settle(){deadline=Math.max(deadline,performance.now()+450);if(frame||pending)request();}
 function stopFlow(){deadline=0;last=0;setActive(false);if(frame&&!pending){cancelAnimationFrame(frame);frame=0;}}
 const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible)stopFlow();});observer.observe(host);
 reduced.addEventListener('change',()=>{if(reduced.matches)stopFlow();});
 setActive(false);
 return {schedule,replay,settle,stop:stopFlow,get phase(){return phase;},get frames(){return frames;},get pending(){return !!pending;}};
}
