import {useId,useRef} from 'react';
import {Info,X} from 'lucide-react';

export default function ReadingCard({name,value,label,tone='neutral',color,context,children}){
  const dialog=useRef(null);
  const heading=useId();
  const badge=label ? <span className={'indicator '+tone}>
    {color&&<span className="category-dot" style={{backgroundColor:color}}/>}{label}
  </span> : null;
  return <div>
    <button className="measure" aria-haspopup="dialog" onClick={()=>dialog.current.showModal()}>
      <span>{name} <Info size={15} aria-hidden="true"/></span>
      <strong>{value}</strong>
      {badge}
    </button>
    <dialog ref={dialog} className="water-help" aria-labelledby={heading}
      onKeyDown={event=>{
        if(event.key==='Escape'){event.preventDefault();dialog.current.close()}
      }}>
      <button className="dismiss" onClick={()=>dialog.current.close()} aria-label="Close explanation"><X size={20}/></button>
      <h2 id={heading}>{name}</h2>
      <p>{context}</p>
      <strong>{value}</strong> {badge}
      {children}
    </dialog>
  </div>;
}
