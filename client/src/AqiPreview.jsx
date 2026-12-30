import {useEffect,useId,useRef,useState} from 'react';
import {Info,X} from 'lucide-react';
import {bands,bandFor,mockAqi} from './mockAqi.js';
import './aqiPreview.css';

function point(value){
  const angle=Math.PI*(1-value/500);
  return [80+70*Math.cos(angle),80-70*Math.sin(angle)].join(' ');
}

// Presentation only: a provider must supply both the index and its provenance.
export function AqiGauge({reading}){
  const [open,setOpen]=useState(false);
  const root=useRef(null);
  const trigger=useRef(null);
  const tip=useId();
  useEffect(()=>{
    if(!open)return;
    const outside=e=>{if(!root.current.contains(e.target))setOpen(false)};
    const escape=e=>{if(e.key==='Escape')setOpen(false)};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  },[open]);
  const band=bandFor(reading?.value);
  if(!band||!reading.disclosure)return null;
  return <div ref={root} className="index-help"
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}
    onPointerLeave={e=>{if(e.pointerType==='mouse'&&!e.currentTarget.contains(document.activeElement))setOpen(false)}}>
    <button type="button" className="index-face" aria-live="polite" aria-atomic="true" ref={trigger} aria-expanded={open} aria-controls={tip}
      onPointerEnter={e=>{if(e.pointerType==='mouse')setOpen(true)}}
      onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}>
      <span className="index-dial">
        <svg viewBox="0 0 160 90" aria-hidden="true">
          {bands.map(b=><path key={b.name} d={`M ${point(Math.max(0,b.min))} A 70 70 0 0 1 ${point(b.max-1)}`}
            fill="none" stroke={b.color} strokeWidth="13"/>)}
          <circle cx="10" cy="80" r="6" fill="#072d30" stroke="white" strokeWidth="3"
            style={{transform:`rotate(${reading.value*180/500}deg)`}}/>
        </svg>
        <strong>{reading.value}</strong>
        <span style={{background:band.color,color:band.min>=401?'white':'#101e21'}}>{band.name}</span>
      </span>
      <span className="index-notice">{reading.disclosure} <Info size={15} aria-label="Category details"/></span>
    </button>
    <div id={tip} className="index-explanation" hidden={!open}>
      <button type="button" aria-label="Close AQI explanation" onClick={()=>{trigger.current.focus();setOpen(false)}}><X size={18}/></button>
      <b>{band.name} · {band.min}–{band.max}</b>
      <div>{band.meaning}</div>
      <div>{reading.disclosure}</div>
    </div>
  </div>;
}

export function useDemoBucket(refreshMs,enabled){
  const [bucket,setBucket]=useState(()=>Math.floor(Date.now()/refreshMs));
  useEffect(()=>{
    if(!enabled)return;
    let timer;
    // Align to shared wall-clock buckets, not the moment a profile opened.
    function sync(){
      clearTimeout(timer);
      const now=Date.now();
      setBucket(Math.floor(now/refreshMs));
      timer=setTimeout(sync,refreshMs-now%refreshMs);
    }
    sync();
    document.addEventListener('visibilitychange',sync);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',sync);
    };
  },[refreshMs,enabled]);
  return bucket;
}

export default function AqiPreview({stationId,bucket}){
  return <section className="index-preview" aria-label="Simulated AQI preview">
    <div className="index-title">Indian AQI preview <span>0 – 500</span></div>
    <AqiGauge reading={mockAqi(stationId,bucket)}/>
  </section>;
}
