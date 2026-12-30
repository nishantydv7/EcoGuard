import {useEffect,useRef} from 'react';
import './pull.css';
import {Leaf} from 'lucide-react';
export function Loader(){
  return <span className="leaf-loader" role="status" aria-label="Loading"><Leaf size={24}/></span>;
}

// Only mounted, read-only loaders opt in. Never resubmit a form or reopen a thread.
export function singleFlight(load){
  let pending;
  return ()=>pending??=load().finally(()=>{pending=undefined});
}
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
      timer=setTimeout(()=>{root.classList.remove('settling');el.className='pull-leaf';busy=false},230);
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
      el.classList.add('spinning');el.setAttribute('aria-label','Loading');
      try{
        const jobs=[...loaders];
        const results=await Promise.allSettled(jobs.map(fn=>fn()));
        if(results.some(result=>result.status==='rejected'))throw Error();
        if(!alive)return;
        el.classList.remove('spinning');
        el.setAttribute('aria-label','Refreshed');
      }catch{
        if(!alive)return;
        el.classList.remove('spinning');el.classList.add('failed');
        el.setAttribute('aria-label','Refresh failed');
      }
      timer=setTimeout(settle,el.classList.contains('failed')?1400:0);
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
  return <div ref={indicator} className="pull-leaf" role="status">
    <Leaf size={30}/><span>Refresh failed</span>
  </div>;
}
