import {Loader} from './PullRefresh';
import ReportLocation from './ReportLocation';
import {Leaf,TriangleAlert,Camera} from 'lucide-react';
import {request} from "./request";
export {request};
import {Contributions,Share} from "./Community";
import {useEffect, useState} from 'react';


export default function Citizen({page,account,refresh}){
  const [error,setError]=useState('');
  const [editing,setEditing]=useState(false);
  const [point,setPoint]=useState(null);
  const [tab,setTab]=useState('Contributions');
  const [busy,setBusy]=useState(false);
  const [places,setPlaces]=useState(null);
  const [version,reload]=useState(0);
  const [items,setItems]=useState(null);
  const [confirmation,setConfirmation]=useState('');
  const reports=page==='reports'||page==='share', report=page==='report';
  const email=account?.email;
  useEffect(()=>{
    if(!reports || !email)return;
    let active=true;
    if(page==='share')Promise.all(['Delhi','Bengaluru'].map(city=>request('resources?city='+city)))
      .then(lists=>{if(active)setPlaces(lists.flat())}).catch(()=>{if(active)setPlaces([])});
    request('reports').then(rows=>{if(active)setItems(rows)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[reports,email,page]);

  async function submit(event){
    event.preventDefault();
    const form=event.currentTarget;
    const body=Object.fromEntries(new FormData(form));
    setBusy(true);setError('');setConfirmation('');
    try{
      if(report){
        if(editing||!point)throw Error('Select the incident location before submitting.');
        [body.latitude,body.longitude]=point;
        const result=await request('reports',body);
        form.reset();setPoint(null);
        setConfirmation('Report '+result.id+' submitted. Status: pending.');
      }else{
        refresh(await request('auth/logout',{}));
        location.hash='home';

      }
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }

  if(page==='logout')return <main className="access signout"><section>
    <Leaf size={34} aria-hidden="true"/>
    {!account?<p role="status"><Loader/></p>:account.error?<><p role="alert">{account.error}</p><button onClick={()=>refresh()}>Retry</button></>:
      email?<><h1>Log out of EcoGuard?</h1><p>Your saved contributions and reports will stay in your account.</p>
        <form onSubmit={submit}>
          {error&&<p role="alert">{error}</p>}
          <button disabled={busy}>{busy?'Logging out…':'Log out'}</button>
          {!busy&&<a href="#home">Cancel</a>}
        </form></>:<><h1>You’re signed out</h1><p role="status">Thanks for visiting EcoGuard.</p>
          <a href="#home">Back to Home</a><a href="#login">Log in again</a></>}
  </section></main>;
  const title={share:'Share a Contribution',reports:'My Contributions',report:'Report an Issue',logout:'Log out'}[page];
  return <main className="page citizen">
    <h1>{title}</h1>
    {error && <p role="alert">{error}</p>}
    {!account ? <p>Checking account…</p> : account.error ?
      <p role="alert">{account.error} <button onClick={()=>refresh()}>Retry</button></p> :
      (report||reports)&&!email ? <section>To share a contribution, report an issue or view submissions, <a href={'#login?next='+page}>log in</a> or <a href={'#register?next='+page}>register</a>.</section> :
      reports ? <>
        {page==='share'?<div className="community">
          <a href="#reports">← My Contributions</a>
          {!places?<Loader/>:places.length?<Share expanded places={places} onSubmitted={()=>reload(n=>n+1)}/>:<p role="alert">Place list unavailable. Refresh to retry.</p>}
        </div>:<div className="submission-grid">
          <a href="#report"><TriangleAlert/><strong>Report an Issue</strong></a>
          <a href="#share"><Camera/><strong>Share a Contribution</strong></a>
        </div>}
        <div className="submission-tabs" role="group" aria-label="My submissions">
          {['Contributions','Reports'].map(label=><button key={label} aria-pressed={tab===label} onClick={()=>setTab(label)}>{label}</button>)}
        </div>
        <div className="submission-list">{tab==='Contributions'?<Contributions compact key={version}/>:!error&&<ReportCards items={items}/>}</div>
      </> :
      <form onSubmit={submit}>
        {report ? <>
          <label>Category<select name="category"><option value="garbage">Garbage</option><option value="illegal dumping">Illegal dumping</option></select></label>
          <label>Title<input name="title" required maxLength={100}/></label>
          <label>Description<textarea name="description" required maxLength={600} rows="3"/></label>
          <ReportLocation value={point} onChange={setPoint} onEditing={setEditing}/>
        </> : <p>Signed in as {email}</p>}
        <button disabled={busy||editing} className="primary">{busy?'Please wait…':report?'Submit report':title}</button>
        {confirmation && <p role="status">{confirmation}</p>}
        {report?<a href="#reports">My Contributions</a>:null}
      </form>}
  </main>
}

export function ReportCards({items,onWithdraw}){
  const [withdrawn,setWithdrawn]=useState([]),[busy,wait]=useState(false),[error,fail]=useState('');
  async function withdraw(id){
    if(busy||!window.confirm('Withdraw this report? It will no longer appear publicly. This cannot be undone.'))return;
    wait(true);fail('');
    try{
      await request('reports/'+id+'/withdraw',{confirm:true});
      setWithdrawn(ids=>[...ids,id]);onWithdraw?.();
    }catch(e){fail(e.message)}
    finally{wait(false)}
  }
  return <>
        {!items && <Loader/>}
        {items?.length===0 && 'No reports submitted yet.'}
        {error&&<p role="alert">{error}</p>}
        {items?.map(item=>withdrawn.includes(item._id)?{...item,status:"withdrawn"}:item).map(item=><section key={item._id}>
          <small><TriangleAlert size={17}/>{item.category} · {item.status}</small><h2>{item.title}</h2>
          {item.reviewReason && <p>Review: {item.reviewReason}</p>}
          <p>{item.description}</p>
          {item.location?.coordinates&&<p>Delhi · {item.location.coordinates.slice().reverse().join(", ")}</p>}{new Date(item.createdAt).toLocaleString()} · {item._id}
          {item.status!=='withdrawn'&&!item.demo&&!item.synthetic&&<div><button type="button" disabled={busy} onClick={()=>withdraw(item._id)}>Withdraw report</button></div>}
        </section>)}
  </>;
}
