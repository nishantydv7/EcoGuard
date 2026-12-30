import {Loader} from './PullRefresh';
import {setTheme} from './theme';
import {ProfileInfo} from './ProfileInfo';
import {VerifyExisting} from './Access';
import {useEffect,useRef,useState} from 'react';
import {Grid3X3,ClipboardList,UserRound,LogOut,MessageCircle,Sun,Moon,ShieldCheck,Ellipsis} from 'lucide-react';
import {Contributions,encode} from './Community';
import {ReportCards,request} from './Citizen';
import './profile.css';

const displayName=user=>user.community?.alias||user.name||'Name not set';

function Avatar({user,src=user.avatar}){
  const initials=(user.community?.alias||user.name||'').split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase();
  return <span className="avatar" aria-hidden="true">{src?<img src={src} alt=""/>:initials||<UserRound size={20}/>}</span>;
}

export function AccountMenu({account,unread}){
  const menu=useRef(null);
  return <>
    <button className="account-toggle" aria-label="Account menu" popoverTarget="account-links">
      <Avatar user={account}/>
    </button>
    <div popover="auto" ref={menu} id="account-links" onClick={()=>menu.current.hidePopover()}
      onKeyDown={event=>{if(event.key==='Escape')menu.current.hidePopover()}}>
      <a href="#profile"><UserRound size={18}/>My Profile</a>
      <a href="#messages"><MessageCircle size={18}/>Messages{unread>0&&<b className="message-count" aria-label={unread+" unread"}>{unread}</b>}</a>
      {['owner','admin'].includes(account.role)&&<a href="#admin"><ShieldCheck size={16} aria-hidden="true"/>{account.role==='owner'?'Owner':'Admin'}</a>}
      <button className="theme-toggle" onClick={()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark')}>
        <span><Moon size={18}/>Dark Theme</span><span><Sun size={18}/>Light Theme</span>
      </button>
      <a href="#logout"><LogOut size={18}/>Log out</a>
    </div>
  </>;
}

function ProfileHeader({account,refresh,revision}){
  const dialog=useRef(null);
  const [counts,count]=useState(null);
  useEffect(()=>{let active=true;request('profile/counts').then(data=>{if(active)count(data)}).catch(()=>{});return ()=>{active=false}},[revision]);
  const [editing,setEditing]=useState(false);
  const [saved,setSaved]=useState(false);
  useEffect(()=>{if(editing)dialog.current.showModal()},[editing]);
  return <>
    <div className="profile-sky">{account.cover&&<img src={account.cover} alt=""/>}</div>
    <div className="profile-summary">
      <Avatar user={account}/>
      <div><div className="profile-name"><h1>{displayName(account)}</h1><VerifyExisting/></div><p>{account.email}</p>{['owner','admin'].includes(account.role)&&<small><ShieldCheck size={16} aria-hidden="true"/>{account.role==='owner'?'Owner':'Admin'}</small>}</div>
      <div className="identity-actions">
      <button aria-haspopup="dialog" onClick={()=>{setSaved(false);setEditing(true)}}>Edit Profile</button></div>
    </div>
    <ProfileInfo {...account.details} joined={account.joined} counts={counts}/>
    <a className="personal-actions"  href="#reports">My Contributions · Share or report an issue →</a>
    <p role="status">{saved?'Profile saved.':''}</p>
    {editing&&<Editor account={account} dialog={dialog} onClose={()=>setEditing(false)}
      refresh={updated=>{refresh(updated);setSaved(true)}}/>}
  </>;
}

function Editor({account,refresh,dialog,onClose}){
  const [publish,setPublish]=useState(!!account.community);
  const [shareAvatar,setShareAvatar]=useState(account.community?.shareAvatar??false);
  const [name,setName]=useState(account.community?.alias??account.name??'');
  const [cover,setCover]=useState(undefined);
  const [shareCover,allowCover]=useState(!!account.details?.shareCover);
  const banner=cover===undefined?account.cover:cover?.preview;
  const [photo,setPhoto]=useState(undefined);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const picker=useRef(null);
  const uploadButton=useRef(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[]);
  const preview=photo===undefined?account.avatar:photo?.preview;
  async function choose(event,isCover=false){
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    setBusy(true);setError('');
    try{
      if(!['image/jpeg','image/png'].includes(file.type)||file.size>2097152)
        throw Error('Choose a JPG or PNG up to 2 MB.');
      const upload=await encode(file);
      const image=new Image();
      image.src='data:'+file.type+';base64,'+upload.bytes;
      await image.decode().catch(()=>{throw Error('Cannot read this photo.')});
      if(image.naturalWidth*image.naturalHeight>16000000)throw Error('Choose a photo up to 16 megapixels.');
      if(isCover){allowCover(false);setCover({upload,preview:image.src})}
      else {setShareAvatar(false);setPhoto({upload,preview:image.src})}
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  async function save(event){
    event.preventDefault();
    setBusy(true);setError('');
    try{
      const fields=new FormData(event.currentTarget);
      const community=publish?{alias:name.trim(),city:fields.get('city'),shareReports:fields.has('shareReports'),shareAvatar:!!preview&&shareAvatar}:null;
      const details={bio:fields.get('bio'),interests:fields.get('interests'),city:fields.get('privateCity'),
        shareDetails:publish&&fields.has('shareDetails'),shareCover:publish&&!!banner&&shareCover};
      const updated=await request('auth/profile',{name:name.trim(),community,details,cover:cover===null?null:cover?.upload,photo:photo===null?null:photo?.upload});
      if(!mounted.current)return;
      refresh(updated);dialog.current.close();
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <dialog className="profile-panel" ref={dialog} aria-labelledby="edit-title" onClose={onClose}
    onCancel={e=>{if(busy)e.preventDefault()}}
    onKeyDown={e=>{if(e.key==='Escape'&&!busy)dialog.current.close()}}>
    <form className="profile-editor" onSubmit={save}>
    <h2 id="edit-title">Edit Profile</h2>
    <Avatar user={account} src={preview||null}/>
    <div>
      <input hidden ref={picker} type="file" accept="image/jpeg,image/png" aria-label="Profile photo" onChange={choose}/>
      <details className="avatar-menu" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();e.currentTarget.open=false;uploadButton.current.focus()}}}>
        <summary ref={uploadButton} aria-label="Profile photo actions"><Ellipsis/></summary>
        <div className="photo-actions">
        <button type="button" disabled={busy} onClick={()=>{uploadButton.current.parentElement.open=false;picker.current.click()}}>{preview?'Replace photo':'Upload photo'}</button>
        {preview&&<button type="button" disabled={busy} onClick={()=>{setPhoto(null);setError('');uploadButton.current.parentElement.open=false;uploadButton.current.focus()}}>Remove photo</button>}
        </div>
      </details>
      <small>JPG or PNG · Up to 2 MB and 16 MP</small>
    </div>
    <label>Display name<input maxLength={60} autoComplete="name" disabled={busy} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Cover photo · JPG or PNG, 2 MB / 16 MP maximum<input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={e=>choose(e,true)}/></label>
    <div className="banner-options" role="group" aria-label="Choose cover artwork">
      {['/pine.webp','/terracotta.webp'].map((src,i)=><button type="button" disabled={busy} key={src}
        aria-pressed={banner===src} onClick={()=>setCover({preview:src,upload:src})}>
        <img src={src} alt={i?'Terracotta horse and Humayun’s Tomb':'Mountain pines and girl'}/></button>)}
    </div>
    {banner&&<div className="cover-preview"><img alt="Cover preview" src={banner}/><button type="button" onClick={()=>{setCover(null);allowCover(false)}}>Remove cover</button></div>}
    <label>Bio<textarea name="bio" maxLength={240} defaultValue={account.details?.bio}/></label>
    <label>My city (private)<select name="privateCity" defaultValue={account.details?.city||''}><option value="">Not set</option><option>Delhi</option><option>Bengaluru</option></select></label>
    <label>Conservation interests<input name="interests" maxLength={120} defaultValue={account.details?.interests}/></label>
    <fieldset className="publish">
      <legend>Community visibility</legend>
      <label><input type="checkbox" checked={publish} onChange={e=>setPublish(e.target.checked)}/> Show a public profile</label>
      {publish&&<>
        <p>Your display name, approved contributions, permitted photos and public reviews appear in Community. Leave the name blank to show no name.</p>
        <label><input type="checkbox" name="shareReports" defaultChecked={account.community?.shareReports}/> Show verified reports (category, date and status only)</label>
        <label>Public city<select name="city" defaultValue={account.community?.city||''}><option value="">Not shared</option><option>Delhi</option><option>Bengaluru</option></select></label>
        <label><input type="checkbox" name="shareDetails" defaultChecked={account.details?.shareDetails}/> Share bio, interests and join month. Leave out contact details.</label>
        {banner&&<label><input type="checkbox" checked={shareCover} onChange={e=>allowCover(e.target.checked)}/> Share cover photo</label>}
        {preview&&<label><input type="checkbox" checked={shareAvatar} onChange={e=>setShareAvatar(e.target.checked)}/> Share this avatar</label>}
      </>}
      {!publish&&<small>Private. Save to remove any public profile and author links.</small>}
    </fieldset>
    {error&&<p role="alert">{error}</p>}
    <p role="status">{photo!==undefined?'Photo preview · Save changes to apply.':''}</p>
    <div className="edit-actions">
      <button type="button" disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
      <button className="primary" disabled={busy}>{busy?'Please wait…':'Save Changes'}</button>
    </div>
    </form>
  </dialog>;
}

function Reports({onDelete}){
  const [items,setItems]=useState(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    request('reports').then(rows=>{if(active)setItems(rows)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[]);
  return <div className="profile-reports"><h2>My reports</h2>
    {error?<p role="alert">{error}</p>:<ReportCards items={items} onDelete={onDelete}/>}
  </div>;
}

const tabs=['Contributions','Reports'];
export default function Profile({account,refresh}){
  const [revision,bump]=useState(0);
  const [tab,setTab]=useState(0);
  const start=useRef(null);
  function swipe(e){
    const point=start.current;
    start.current=null;
    if(!point||e.touches.length)return;
    const end=e.changedTouches[0],dx=end.clientX-point.clientX,dy=end.clientY-point.clientY;
    if(Math.abs(dx)>55&&Math.abs(dx)>2*Math.abs(dy))setTab(dx<0?1:0);
  }
  if(!account)return <main className="page"><Loader/></main>;
  if(account.error)return <main className="page" role="alert">{account.error} <button onClick={()=>refresh()}>Retry</button></main>;
  if(!account.email)return <main className="page"><a href="#login?next=profile">Log in</a> to view your profile.</main>;
  return <main className="my-profile">
    <ProfileHeader revision={revision} account={account} refresh={refresh}/>
    <div className="profile-feed" onTouchStart={e=>{start.current=e.touches.length===1&&!e.target.closest('dialog')?e.touches[0]:null}}
      onTouchCancel={()=>{start.current=null}} onTouchEnd={swipe}>
      <div role="tablist" aria-label="My activity" onKeyDown={e=>{
        const index={ArrowLeft:1-tab,ArrowRight:1-tab,Home:0,End:1}[e.key];
        if(index===undefined)return;
        e.preventDefault();setTab(index);e.currentTarget.children[index].focus();
      }}>
        {tabs.map((label,i)=><button key={label} role="tab" id={'activity-'+i} aria-selected={tab===i}
          tabIndex={tab===i?0:-1} aria-controls={'panel-'+i} onClick={()=>setTab(i)}>
          {i?<ClipboardList size={18}/>:<Grid3X3 size={18}/>}{label}
        </button>)}
      </div>
      {tabs.map((label,i)=><div key={label} role="tabpanel" tabIndex={0} id={'panel-'+i} aria-labelledby={'activity-'+i} hidden={tab!==i}>
        {tab===i&&(i?<Reports onDelete={()=>bump(n=>n+1)}/>:<Contributions grid onDelete={()=>bump(n=>n+1)}/>)}
      </div>)}
    </div>
  </main>;
}
