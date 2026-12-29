import {useEffect,useRef} from 'react';
import './pull.css';

// Only mounted, read-only loaders opt in. Never resubmit a form or reopen a thread.
const loaders=new Set();
export function registerPull(load){
  loaders.add(load);
  return ()=>loaders.delete(load);
}
export function usePullData(load){
  useEffect(()=>{
    if(!load)return;
    return registerPull(load);
  },[load]);
}

export default function PullRefresh({route}){
  const indicator=useRef(null);
  useEffect(()=>{
    const el=indicator.current;
    const root=document.getElementById('root');
    const mobile=matchMedia('(max-width: 950px)');
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let start,dragging=false,busy=false,alive=true,timer;
    function draw(distance){
      const p=Math.min(1,distance/76);
      root.style.setProperty('--pull',(reduce.matches?0:distance)+'px');
      el.style.setProperty('--growth',p);
      el.setAttribute('aria-label',p===1?'Release to refresh':'Pull to refresh');
    }
    function settle(){
      start=null;dragging=false;
      busy=true;
      root.classList.remove('pulling');
      root.classList.add('settling');
      draw(0);
      timer=setTimeout(()=>{root.classList.remove('settling');el.className='pull-tree';busy=false},230);
    }
    function begin(e){
      if(dragging)return settle();
      if(busy||!mobile.matches||!loaders.size||scrollY>0||e.touches.length!==1||
        document.querySelector('dialog[open],:popover-open')||
        e.target.closest('input,textarea,select,video,form,.leaflet-container,.thread,[contenteditable]'))return;
      for(let node=e.target;node&&node!==root;node=node.parentElement){
        if(/auto|scroll/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight)return;
      }
      start=e.touches[0];
    }
    function move(e){
      if(!start)return;
      if(e.touches.length!==1||scrollY>0||!e.cancelable)return settle();
      const dy=e.touches[0].clientY-start.clientY,dx=e.touches[0].clientX-start.clientX;
      if(!dragging){
        if(dy<0||Math.abs(dx)>Math.max(6,dy)){start=null;return}
        if(dy<5)return;
        dragging=true;
        root.classList.add('pulling');
      }
      e.preventDefault();
      draw(Math.max(0,Math.min(106,dy*.58)));
    }
    async function end(e){
      start=null;
      if(!dragging)return;
      if(e.type==='touchcancel'||Number(el.style.getPropertyValue('--growth'))<1||!loaders.size)return settle();
      dragging=false;busy=true;
      draw(76);
      el.setAttribute('aria-label','Refreshing');
      try{
        const jobs=[...loaders];
        const results=await Promise.allSettled(jobs.map(fn=>fn()));
        if(results.some(result=>result.status==='rejected'))throw Error();
        if(!alive)return;
        el.classList.add('bloom');
        el.setAttribute('aria-label','Refreshed');
      }catch{
        if(!alive)return;
        el.classList.add('failed');
        el.setAttribute('aria-label','Refresh failed');
      }
      timer=setTimeout(settle,el.classList.contains('failed')?1400:460);
    }
    document.documentElement.classList.add('can-pull');
    window.addEventListener('touchstart',begin,{passive:true});
    window.addEventListener('touchmove',move,{passive:false});
    window.addEventListener('touchend',end);
    window.addEventListener('touchcancel',end);
    return ()=>{
      alive=false;clearTimeout(timer);
      document.documentElement.classList.remove('can-pull');
      root.classList.remove('pulling','settling');root.style.removeProperty('--pull');
      window.removeEventListener('touchstart',begin);window.removeEventListener('touchmove',move);
      window.removeEventListener('touchend',end);window.removeEventListener('touchcancel',end);
    };
  },[route]);
  return <div ref={indicator} className="pull-tree" role="status">
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path fill="currentColor" d="M12 39C-1 25 13 16 19 17C23-2 48 5 46 19C64 19 64 44 45 45H20Q14 44 12 39"/>
      <path stroke="#704a32" strokeWidth="3" fill="none" strokeLinecap="round" d="M32 22V55M19 29L32 40L46 28M22 57L32 52L42 57"/>
      <g fill="#bafa78"><path d="M32 26Q15 24 22 12Q36 13 32 26M40 32Q40 16 54 23Q53 36 40 32M23 37Q8 43 10 29Q21 26 23 37"/></g>
      <path className="dust" stroke="#929c98" strokeWidth="4" strokeLinecap="round" d="M5 18h15M40 12h13M44 36h14M6 42h8"/>
    </svg><span>Refresh failed</span>
  </div>;
}
