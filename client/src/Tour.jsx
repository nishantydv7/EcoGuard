import {useLayoutEffect,useRef,useState} from 'react';

const key='ecoguard.analytics.tour.v1';
export function needsTour(){
  try{return !localStorage.getItem(key)}catch{return false}
}
export default function Tour({dismiss,summary}){
  const steps=[
    ['.view-switch h2',summary.city+' air quality','Explore calculated AQI from OpenAQ measurements: '+summary.range.join(' – ')+'. Missing years are gaps, not clean air.'],
    ['.overview-period label','Choose a period','Use Year to revisit a different year. The date range follows the selected year.'],
    ['.overview-cards > :first-child','Read the summary','Check average AQI and station coverage. Higher AQI means worse air quality.'],
    ['.trend-heading h2','Explore the trend','See the monthly change here. Open Detailed Analysis for the interactive chart and other intervals.'],
    ['.overview-insights > small','Find insights','These comparisons come from available records. The notes below each fact explain which months or stations were included.'],
    ['.analysis-mode button','Explore Detailed Analysis','After finishing, select Detailed Analysis for station comparisons, pollutants, custom dates and weather relationships.']
  ];
  return <Walkthrough steps={steps} dismiss={()=>{
    try{localStorage.setItem(key,'seen')}catch{}
    dismiss();
  }}/>;
}

// One modal focus scope; the fixed frame is independent of Leaflet and sidebar clipping.
export function Walkthrough({steps,dismiss,onStep}){
  const ref=useRef(null);
  const [index,set]=useState(0);
  const [selector,title,copy]=steps[index];
  const direction=useRef(1);
  function move(delta){
    direction.current=delta;
    const next=index+delta;
    if(next<0||next>=steps.length)dismiss();
    else {onStep?.(next);set(next)}
  }
  useLayoutEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  useLayoutEffect(()=>{
    const dialog=ref.current, frame=dialog.firstElementChild;
    const root=dialog.closest('main');
    let target,timeout,raf;
    function position(){
      const box=target.getBoundingClientRect();
      const center=box.left+box.width/2;
      const left=Math.max(12,Math.min(center-dialog.offsetWidth/2,innerWidth-dialog.offsetWidth-12));
      const above=box.top>innerHeight-box.bottom;
      const available=(above?box.top:innerHeight-box.bottom)-32;
      dialog.lastElementChild.style.maxHeight=Math.max(80,available)+'px';
      const top=above?box.top-18-dialog.offsetHeight:box.bottom+18;
      Object.assign(dialog.style,{top:top+'px',left:left+'px'});
      dialog.classList.toggle('above',above);
      dialog.style.setProperty('--tip',Math.max(18,Math.min(dialog.offsetWidth-18,center-left))+'px');
      Object.assign(frame.style,{left:box.left-4+'px',top:box.top-4+'px',width:box.width+8+'px',height:box.height+8+'px'});
    }
    function locate(){
      const next=selector.split('|').map(part=>root.querySelector(part)).find(el=>el?.getClientRects().length);
      if(!next){
        dialog.style.visibility='hidden';
        if(!timeout)timeout=setTimeout(()=>move(direction.current),650);
        return;
      }
      clearTimeout(timeout);timeout=null;
      target=next;
      target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      dialog.style.visibility='visible';
      position();
    }
    const redraw=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(locate)};
    const observer=new MutationObserver(redraw);
    observer.observe(root,{childList:true,subtree:true});
    locate();
    dialog.lastElementChild.scrollTop=0;
    dialog.querySelector('button').focus({preventScroll:true});
    window.addEventListener('resize',redraw);
    window.addEventListener('scroll',redraw,true);
    return ()=>{
      clearTimeout(timeout);cancelAnimationFrame(raf);observer.disconnect();
      window.removeEventListener('resize',redraw);
      window.removeEventListener('scroll',redraw,true);
    };
  },[selector]);
  return <dialog ref={ref} className="guide" aria-labelledby="tour-title" aria-describedby="tour-copy"
    onCancel={e=>{e.preventDefault();dismiss()}} onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();dismiss();return}
      if(e.key==='ArrowLeft'&&index)move(-1);
      if(e.key==='ArrowRight')move(1);
    }}>
    <div aria-hidden="true" className="spot-frame"/>
    <section aria-live="polite">
      <div><small>Step {index+1} of {steps.length}</small><button onClick={dismiss}>Skip</button></div>
      <h2 id="tour-title">{title}</h2><p id="tour-copy">{copy}</p>
      <div><button disabled={!index} onClick={()=>move(-1)}>Back</button>
        <button className="primary" onClick={()=>move(1)}>{index===steps.length-1?'Done':'Next'}</button></div>
    </section>
  </dialog>;
}
