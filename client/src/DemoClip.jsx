import {useEffect,useRef,useState} from 'react';

let playing;
function claim(video){
  if(playing!==video)playing?.pause();
  playing=video;
}

export default function DemoClip({row,expanded}){
  const ref=useRef(null);
  const [failed,setFailed]=useState(false);
  const src='/api/demo-media/'+row.video+'.mp4#t=0.1';
  useEffect(()=>{
    const video=ref.current;
    if(!video)return;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let visible=false,manual=false;
    const sync=()=>{
      if(!visible||document.hidden||(document.querySelector('dialog[open]')&&!video.closest('dialog[open]'))){
        video.pause();return;
      }
      if(expanded||manual||motion.matches||navigator.connection?.saveData||!video.paused)return;
      video.muted=true;
      video.play().catch(()=>{}); // Native controls remain usable if autoplay is denied.
    };
    const interact=()=>{manual=true};
    const stopAuto=()=>{if(!manual&&motion.matches)video.pause()};
    motion.addEventListener('change',stopAuto);
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.intersectionRatio>=.6;
      sync();
    },{threshold:[0,.6]});
    observer.observe(video);
    const modal=new MutationObserver(sync);
    modal.observe(document.body,{attributes:true,attributeFilter:['open'],subtree:true});
    document.addEventListener('visibilitychange',sync);
    video.addEventListener('pointerdown',interact);
    video.addEventListener('keydown',interact);
    return ()=>{
      motion.removeEventListener('change',stopAuto);
      observer.disconnect();modal.disconnect();
      document.removeEventListener('visibilitychange',sync);
      video.removeEventListener('pointerdown',interact);
      video.removeEventListener('keydown',interact);
      video.pause();
      if(playing===video)playing=null;
    };
  },[expanded,src]);
  return <figure className={'story-picture demo-clip'+(expanded?' expanded':'')}>
    {failed?<p>Video unavailable</p>:<video ref={ref} src={src} controls playsInline muted={!expanded}
      aria-label={row.title+' · AI-generated demo'} preload="none"
      onPlay={event=>claim(event.currentTarget)} onError={()=>setFailed(true)}/>}
    <figcaption>AI-generated demo simulation · Not evidence</figcaption>
  </figure>;
}
