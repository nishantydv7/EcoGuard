import {useEffect,useRef,useState} from 'react';

let playing;
function claim(video){
  if(playing!==video)playing?.pause();
  playing=video;
}

export default function DemoClip({row,expanded}){
  const ref=useRef(null);
  const [failed,setFailed]=useState(false);
  const src='/api/demo-media/'+row.video+'.mp4';
  useEffect(()=>{
    const video=ref.current;
    if(!video)return;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let visible=false,manual=false;
    const sync=()=>{
      if(!visible||document.hidden||(document.querySelector('dialog[open]')&&!video.closest('dialog[open]'))){
        const active=playing===video&&!video.paused;
        video.pause();if(active)queueMicrotask(()=>document.dispatchEvent(new Event('clip-left')));return;
      }
      if((playing&&playing!==video&&!playing.paused)||expanded||manual||motion.matches||navigator.connection?.saveData||!video.paused)return;
      video.muted=true;
      video.play().catch(()=>{}); // Native controls remain usable if autoplay is denied.
    };
    const interact=()=>{if(playing===video&&visible&&!document.hidden&&!video.ended&&!document.querySelector('dialog[open]')&&!motion.matches)manual=true};
    const resumed=()=>{manual=false};
    const stopAuto=()=>{if(!manual&&motion.matches)video.pause()};
    motion.addEventListener('change',stopAuto);
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.intersectionRatio>=(visible ? .22 : .6);
      sync();
    },{threshold:[0,.22,.6]});
    observer.observe(video);
    const resume=()=>{if(playing!==video)sync()};
    const modal=new MutationObserver(sync);
    modal.observe(document.body,{attributes:true,attributeFilter:['open'],subtree:true});
    document.addEventListener('clip-left',resume);
    document.addEventListener('visibilitychange',sync);
    video.addEventListener('pause',interact);
    video.addEventListener('play',resumed);
    return ()=>{
      motion.removeEventListener('change',stopAuto);
      observer.disconnect();modal.disconnect();
      document.removeEventListener('clip-left',resume);
      document.removeEventListener('visibilitychange',sync);
      video.removeEventListener('pause',interact);
      video.removeEventListener('play',resumed);
      video.pause();
      if(playing===video)playing=null;
    };
  },[expanded,src,failed]);
  return <figure className={'story-picture demo-clip'+(expanded?' expanded':'')}>
    {failed?<p>Video unavailable. <button type="button" onClick={()=>setFailed(false)}>Retry playback</button></p>:<video ref={ref} src={src} controls playsInline muted={!expanded}
      aria-label={row.title+' · AI-generated demo'} preload="none"
      onPlay={event=>claim(event.currentTarget)} onError={()=>setFailed(true)}/>}
    <figcaption>AI-generated demo simulation · Not evidence</figcaption>
  </figure>;
}
