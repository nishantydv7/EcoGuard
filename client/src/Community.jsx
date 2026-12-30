import {Loader} from './PullRefresh';
import {Author,Examples} from './DemoCommunity';
import {Camera} from "lucide-react";
import {createContext,useContext,useEffect,useState,useRef} from 'react';
import {request} from './request';
import './community.css';

export const Account=createContext(null);
export function encode(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('Could not read photo.'));
    reader.onload=()=>resolve({name:file.name,bytes:reader.result.split(',')[1]});
    reader.readAsDataURL(file);
  });
}

export function Share({places,onSubmitted}){
  const account=useContext(Account);
  const [message,set]=useState('');
  const [done,success]=useState(false);
  const sending=useRef(false);
  const [invalid,mark]=useState('');
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  function photoError(files){
    if(files.length>2)return 'Choose no more than 2 photos.';
    if(files.some(f=>f.size>2097152))return 'Each photo must be 2 MB or smaller.';
    if(files.some(f=>!/^image\/(jpeg|png)$/.test(f.type)))return 'Choose JPG or PNG photos.';
  }
  function problem(field,text){
    mark(field.name);set(text);field.focus();
  }
  const [busy,wait]=useState(false);
  async function submit(e){
    e.preventDefault();
    if(sending.current)return;
    const form=e.currentTarget;
    const fields=new FormData(form);
    const files=[...form.elements.photos.files];
    const controls=form.elements;
    for(const field of controls){
      if(!field.name)continue;
      if(field.required&&!field.value.trim())return problem(field,'Please complete '+field.labels[0].firstChild.textContent.trim()+'.');
      if(!field.validity.valid)return problem(field,field.validationMessage);
    }
    const error=photoError(files);
    if(error)return problem(controls.photos,error);
    if(files.length&&!fields.has('permission'))return problem(controls.permission,'Confirm photo permission or remove the photos.');
    sending.current=true;wait(true);mark('');set('');success(false);
    try{
      await request('contributions',{...Object.fromEntries(fields),photos:await Promise.all(files.map(encode)),
        permission:fields.has('permission'),demo:fields.get('demo')==='yes'});
      form.reset();onSubmitted();success(true);
    }catch(err){if(/photo|JPG|PNG/i.test(err.message))problem(controls.photos,err.message);else set(err.message)}finally{sending.current=false;wait(false)}
  }
  return <>
    {!account?.email?<a href="#login">Log in to contribute</a>:
      <form className="share-form" noValidate onSubmit={submit} aria-busy={busy}
        onChange={e=>{
          success(false);
          if(e.target.name==='photos'){
            const error=photoError([...e.target.files]);
            if(error)return problem(e.target,error);
          }
          if(!invalid||invalid===e.target.name||(invalid==="permission"&&e.target.name==="photos")){mark('');set('')}
        }}>
      <fieldset disabled={busy}>
        <label>Nature Explorer place<select name="resourceId" aria-invalid={invalid==="resourceId"} aria-describedby={invalid==="resourceId"?"share-error":undefined} required defaultValue="">
          <option value="" disabled>Choose a place</option>
          {places.map(p=><option key={p.id} value={p.id}>{p.city} · {p.name}</option>)}
        </select></label>
        {invalid==="resourceId"&&<p id="share-error" role="alert">{message}</p>}
        <label>Activity<select name="category">{['Litter cleanup','Tree care','Awareness','Responsible visit','Other'].map(c=><option key={c}>{c}</option>)}</select></label>
        <label>Title<input name="title" aria-invalid={invalid==="title"} aria-describedby={invalid==="title"? "share-error":undefined} placeholder="Tree care / Lake cleanup" maxLength={80} required/></label>
        {invalid==="title"&&<p id="share-error" role="alert">{message}</p>}
        <label>What did you do?<textarea name="description" aria-invalid={invalid==="description"} aria-describedby={invalid==="description"? "share-error":undefined} placeholder="Watered young trees / Collected plastic litter" maxLength={400} required/></label>
        {invalid==="description"&&<p id="share-error" role="alert">{message}</p>}
        <label>Activity date<input type="date" name="date" aria-invalid={invalid==="date"} aria-describedby={invalid==="date"? "share-error":undefined} max={today} required/></label>
        {invalid==="date"&&<p id="share-error" role="alert">{message}</p>}
        <label>Submission type<select name="demo" aria-invalid={invalid==="demo"} aria-describedby={invalid==="demo"? "share-error":undefined} required defaultValue=""><option value="">Choose one</option><option value="yes">Demo · never public</option><option value="no">Real activity</option></select></label>
        {invalid==="demo"&&<p id="share-error" role="alert">{message}</p>}
        <p>Leave out names, faces, addresses, plates and precise locations. Only approved photos and a reviewer’s summary can appear publicly.</p>
        <label>Optional photos · up to 2 JPG/PNG, 2 MB and 16 MP each<input type="file" name="photos" aria-invalid={invalid==="photos"} aria-describedby={invalid==="photos"? "share-error":undefined} multiple accept=".jpg,.jpeg,.png"/></label>
        {invalid==="photos"&&<p id="share-error" role="alert">{message}</p>}
        <label><input type="checkbox" name="permission" aria-invalid={invalid==="permission"} aria-describedby={invalid==="permission"? "share-error":undefined}/> I took these photos and have permission to share them publicly.</label>
        {invalid==="permission"&&<p id="share-error" role="alert">{message}</p>}
        {message&&!invalid&&<p role="alert">{message}</p>}
      </fieldset>
        <button className="primary" disabled={busy}>{busy?'Sending…':'Submit for review'}</button>
        {done&&<div className="share-success" role="status"><strong>Your contribution has been submitted for review.</strong>
          <p>An administrator will review your submission. You can track its status in My Contributions.</p></div>}
      </form>}

  </>;
}

export function Community({place}){
  const {id}=place;
  const account=useContext(Account);
  return <div className="community">
    <h2>Community Contributions</h2>
    <p>Personal stories and citizen photos, not independently measured improvements.</p>
    {account?.email&&<a href="#reports">My contributions &amp; removal</a>}
    <Contributions resource={id}/>
  </div>;
}

import {PostMenu,usePosts} from './Visibility';
export function Contributions({onDelete,compact=false,admin=false,resource,grid=false}){
  const {version:visibilityVersion}=usePosts();
  const [selected,select]=useState(null);
  const [rows,show]=useState(null);
  const [message,set]=useState('');
  const [version,reload]=useState(0);
  const [busy,wait]=useState(false);
  const path=resource?'contributions/public/'+resource:admin?'admin/contributions':'contributions';
  useEffect(()=>{
    let active=true;
    show(null);
    request(path).then(items=>{if(active)show(items)}).catch(()=>{if(active)set('Contributions unavailable. Please try again later.')});
    return ()=>{active=false};
  },[path,version,resource&&visibilityVersion]);
  async function act(e,id){
    e.preventDefault();
    const status=e.nativeEvent.submitter.value;
    wait(true);set('');
    try{
      await request(path+'/'+id+'/review',{...Object.fromEntries(new FormData(e.currentTarget)),status});
      select(null);
      set('Decision saved.');reload(v=>v+1);
    }catch(err){set(err.message)}finally{wait(false)}
  }
  return <div className="community">
    {!compact&&!resource&&<h2>{admin?'Conservation review':'My contributions'}</h2>}
    {admin&&<p>Reject images with faces, private locations, identifying details or unclear rights. Never publish tests or personal details. Demo items always stay private.</p>}
    <p role="status">{message||(!rows?<Loader/>:'')}</p>
    {rows?.length===0&&<p>{resource?'No approved member stories yet.':'No contributions yet.'}</p>}
    {grid&&<div className="activity-grid">{rows?.map(item=>
      <div className="profile-tile" key={item._id}>
      {!admin&&!resource&&item.status==='withdrawn'&&<PostMenu id={'contribution:'+item._id} owned
        label={'Archived post actions: '+(item.title||item.category||'Contribution')+' '+item.date}
        onDelete={()=>{select(null);show(list=>list.filter(row=>row._id!==item._id));onDelete?.()}}/>}
      <button className={item.photos?.length?undefined:"text-tile"} onClick={()=>select(item)} aria-haspopup="dialog">
        {item.photos?.[0]?<img loading="lazy" alt="" src={'/api/contributions/'+item._id+'/photos/'+item.photos[0].name}/>:<Camera aria-hidden="true"/>}
        <span className="activity-status">{item.status==='withdrawn'?'Archived':item.status}{(item.demo!==false||item.status!=='approved')&&' · Private'}</span>
        <span className="activity-title">{item.title||item.category||"Contribution"}</span>
      </button></div>)}</div>}
    {(grid?(selected?[selected]:[]):rows)?.map(item=><Activity key={item._id} modal={grid} close={()=>select(null)} title={item.title||item.category||'Contribution'}>
      <PostMenu id={"contribution:"+item._id} owned={!admin&&(!resource||item.mine)} onDelete={resource?undefined:()=>{
        select(null);show(list=>list.filter(row=>row._id!==item._id));onDelete?.();
      }}/>
      {!resource&&<small>{compact&&<Camera size={17}/>}{item.place} · {item.status==='withdrawn'?'Archived':item.status} {item.demo?' · Demo (private)':''}</small>}
      {resource&&<Author person={item.author}/>}
      <strong>{item.category} · {item.date}</strong>
      {item.title&&<h3>{item.title}</h3>}
      {item.description&&<p>{item.description}</p>}
      {item.caption&&<p>{item.caption}</p>}
      {item.photos?.map((photo,i)=><img key={photo.name} loading="lazy" alt={'Community photo '+(i+1)+' · '+item.category} src={'/api/contributions/'+item._id+'/photos/'+photo.name}/>)}
      {item.history?.map(h=><p key={h.at}>{new Date(h.at).toLocaleString()} · {h.status==='withdrawn'?'Archived':h.status} {h.reason}</p>)}
      {admin&&['pending','approved'].includes(item.status)&&
        <form onSubmit={e=>act(e,item._id)}>
          {admin&&<label>Reason visible to contributor<input name="reason" maxLength={240} required/></label>}
          {item.status==='approved'?<button value="removed" disabled={busy}>Remove from gallery</button>:<>
            <label>Public summary for approval<textarea name="caption" maxLength={250}/></label>
            <div className="decisions"><button disabled={busy} value="approved">Approve</button><button disabled={busy} value="rejected">Reject</button></div>
          </>}
        </form>}
    </Activity>)}
    {resource&&<Examples type="Contribution" place={resource}/>}
  </div>;
}

function Activity({modal,close,title,children}){
  if(!modal)return <article>{children}</article>;
  return <dialog aria-label={title} onClose={close} ref={openActivity}
    onKeyDown={event=>{if(event.key==='Escape')event.currentTarget.close()}}>
    <button onClick={e=>e.currentTarget.closest('dialog').close()}>Close</button>
    <article>{children}</article>
  </dialog>;
}

function openActivity(node){
  if(node&&!node.open)node.showModal();
}
