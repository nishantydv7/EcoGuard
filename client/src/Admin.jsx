import {Loader} from './PullRefresh';
import {HiddenPosts,PostMenu,usePosts} from './Visibility';
import VisitorReviews from './VisitorReviews';
import {SummaryAdmin} from "./PlaceSummary";
import {Contributions} from "./Community";
import {useState,useEffect} from 'react';
import {request} from './Citizen';

export default function Admin({account,safety}){
  if(!['admin','owner'].includes(account?.role))return <main className="page"><h1>{account?'Administrator access required':'Checking access…'}</h1></main>;
  return <Queue owner={account.role==='owner'} safety={safety}/>;
}

function Queue({owner,safety}){
  const {manage,error}=usePosts();
  const [queue,switchQueue]=useState(owner&&safety?"safety":"reports");
  const [status,setStatus]=useState('pending');
  const [category,setCategory]=useState('');
  const [version,reload]=useState(0);
  const [rows,setRows]=useState(null);
  const [message,notify]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(queue!=='reports')return;
    let active=true;
    setRows(null);
    const query=new URLSearchParams();
    if(status)query.set('status',status);
    if(category)query.set('category',category);
    request('admin/reports?'+query).then(data=>{if(active)setRows(data)})
      .catch(e=>{if(active){setRows([]);notify(e.message)}});
    return ()=>{active=false};
  },[queue,status,category,version]);

  async function review(e,id){
    e.preventDefault();
    const reason=e.currentTarget.elements.reason.value;
    const status=e.nativeEvent.submitter.value;
    setBusy(true);
    try{
      await request('admin/reports/'+id+'/review',{status,reason});
      notify('Report marked '+status+'.');
      reload(n=>n+1);
    }catch(error){notify(error.message)}
    finally{setBusy(false)}
  }
  return <main className="page citizen moderation">
    <h1>{owner?"Owner":"Admin"} dashboard</h1>
    <div className="tabs" style={{flexWrap:"wrap"}}><button aria-pressed={queue==="reports"} onClick={()=>switchQueue("reports")}>Issue reports</button><button aria-pressed={queue==="contributions"} onClick={()=>switchQueue("contributions")}>Contributions</button>{manage&&<button aria-pressed={queue==="hidden"} onClick={()=>switchQueue("hidden")}>Hidden posts</button>}{owner&&<><button aria-pressed={queue==="safety"} onClick={()=>switchQueue("safety")}>Safety &amp; Users</button><button aria-pressed={queue==="summary"} onClick={()=>switchQueue("summary")}>Place summaries</button><button aria-pressed={queue==="reviews"} onClick={()=>switchQueue("reviews")}>Visitor reviews</button></>}</div>
    {owner&&error&&<p role="alert">Post visibility unavailable. Refresh to retry.</p>}
    {queue==="hidden"?(manage&&<HiddenPosts/>):queue==="safety"&&owner?<Safety/>:queue==="reviews"?<VisitorReviews admin/>:queue==="summary"?<SummaryAdmin/>:queue==="contributions"?<Contributions admin/>:<>
    <div className="filters queue-filters">
      <label>Status<select value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="">All statuses</option>{['pending','verified','rejected','resolved'].map(s=><option key={s}>{s}</option>)}
      </select></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">All categories</option><option>garbage</option><option>illegal dumping</option>
      </select></label>
      <button onClick={()=>{notify('');reload(n=>n+1)}}>Refresh</button>
    </div>
    <p role="status">{message}</p>
    {!rows?<Loader/>:!rows.length?'No matching reports.':rows.map(r=>
      <section className="review-card" key={r._id}>
        <div className="review-meta">
          <span>{r.category}</span><span className={'area-badge '+r.status}>{r.status}</span>
          <time dateTime={r.createdAt} title={new Date(r.createdAt).toLocaleString()}>{new Date(r.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</time>
        </div>
        <PostMenu id={"report:"+r._id}/><h2>{r.title}</h2><p>{r.description}</p>
        <details><summary>Location &amp; review history</summary>
        <dl className="report-location" aria-label="Private report location">
          <div><dt>Latitude</dt><dd>{r.location.coordinates[1]}° N</dd></div>
          <div><dt>Longitude</dt><dd>{r.location.coordinates[0]}° E</dd></div>
        </dl>
        {r.history?.map(h=><p key={h.at}>{h.from} → {h.status} · {new Date(h.at).toLocaleString()} · Reviewer {h.reviewerId}<br/>{h.reason}</p>)}
        </details>
        {['pending','verified'].includes(r.status)&&<form className="review" onSubmit={e=>review(e,r._id)}>
          <label>Reason visible to the reporter<textarea name="reason" required rows={2} maxLength={400}/></label>
          <div className="filters">{(r.status==='pending'?['verified','rejected']:['resolved']).map(s=>
            <button className="primary" disabled={busy} key={s} value={s}>{s==='verified'?'Verify & publish area':s==='rejected'?'Reject':'Mark resolved'}</button>)}</div>
        </form>}
      </section>)}
    </>}
  </main>
}

function Safety(){
  const [rows,set]=useState([]),[notice,say]=useState('Loading…'),[busy,wait]=useState(false);
  const [total,setTotal]=useState(null);
  const [selected,select]=useState(null),[action,choose]=useState('');
  async function load(){
    const {users,total}=await request('safety/users');
    setTotal(total);
    set(users.sort((a,b)=>b.reports-a.reports||Number(!!b.limit)-Number(!!a.limit)));
  }
  useEffect(()=>{load().then(()=>say('')).catch(e=>say(e.message))},[]);
  async function submit(e){
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    wait(true);say('');
    try{
      await request('safety/'+selected.id,{...fields,action});
      select(null);say('Account action completed.');await load();
    }catch(err){say(err.message)}finally{wait(false)}
  }
  return <section className="safety">
    <h2>Safety &amp; Users {total!==null&&<small>· {total} registered</small>}</h2>
    <p>Last seven days · Flags are not proof of abuse. No private messages are shown.</p>
    <p role="status">{notice}</p>
    {selected?<form key={selected.id} onSubmit={submit}>
      <h3>{selected.name||'Name not set'} · {selected.id}</h3>
      <label>Account action<select required value={action} onChange={e=>choose(e.target.value)}>
        <option value="">Choose…</option>
        {!selected.deleting&&<><option value={selected.suspended?'restore':'suspend'}>{selected.suspended?'Unsuspend':'Suspend'}</option>
        <option value="revoke">Revoke all sessions</option></>}
        <option value="delete">Permanently delete</option>
      </select></label>
      <label>Reason for audit (no personal details)<textarea name="reason" required maxLength={240}/></label>
      {action==='delete'&&<>
        <p>Permanent: removes this account, photos, submissions, reviews, abuse reports and entire conversations for both participants. The restricted audit record remains.</p>
        <label>Owner password<input type="password" autoComplete="current-password" required name="password"/></label>
        <label>Type DELETE {selected.id.slice(-6)}<input required name="confirmation" autoComplete="off"/></label>
      </>}
      <button className="primary" disabled={busy||!action}>{action==='delete'?'Delete permanently':'Apply action'}</button>
      <button type="button" disabled={busy} onClick={()=>select(null)}>Cancel</button>
    </form>:rows.map(row=><div key={row.id} className="chat-row">
      <div><b>{row.name||'Name not set'}</b>
        <span>{row.email}</span><code>User ID: {row.id}</code>
        {row.username&&<span>Username: {row.username}</span>}
        <small>{row.role} · {row.deleting?'Deletion pending':row.suspended?'Suspended':'Active'} · {row.verified?'Verified':'Unverified'}</small>
        {row.reports>0&&<strong>Abuse reports: {row.reports}</strong>}
        {row.limit&&<small>{row.limit.kind} limit · {new Date(row.limit.at).toLocaleString()}</small>}
      </div>
      {row.role!=='owner'&&<button className="primary" onClick={()=>{select(row);choose('');say('')}}>Manage</button>}
    </div>)}
  </section>
}
