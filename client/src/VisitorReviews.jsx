import {Loader} from './PullRefresh';
import {Author,Examples} from './DemoCommunity';
import {MessageSquareText} from 'lucide-react';
import {useContext,useEffect,useState} from 'react';
import {Account} from './Community';
import {request} from './request';

export default function VisitorReviews({id,admin=false}){
  const account=useContext(Account);
  const [writing,write]=useState(false);
  const [rows,set]=useState(null);
  const [busy,wait]=useState(false);
  const [message,notify]=useState('');
  const [error,fail]=useState('');
  useEffect(()=>{
    let active=true;
    request(admin?'admin/reviews':'reviews/'+id).then(items=>{if(active)set(items)})
      .catch(()=>{if(active)fail('Visitor reviews unavailable. Try again later.')});
    return ()=>{active=false};
  },[id,admin]);
  async function submit(e){
    e.preventDefault();
    const form=e.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    wait(true);fail('');notify('');
    try{
      await request('reviews',{...fields,resourceId:id,demo:fields.demo==='yes'});
      form.reset();write(false);notify('Submitted for moderation. Demo reviews always stay private.');
    }catch(err){fail(err.message)}finally{wait(false)}
  }
  async function decide(item,status){
    wait(true);fail('');
    try{
      await request('admin/reviews/'+item._id,{status});
      set(list=>list.map(row=>row===item?{...row,status}:row));
      notify('Decision saved.');
    }catch(err){fail(err.message)}finally{wait(false)}
  }
  return <div className="visitor-reviews">
    {!admin&&<div className="reviews-heading">
      <h2><MessageSquareText size={21}/>Visitor Reviews</h2>
      {account?.email?<button className="primary" aria-expanded={writing} onClick={()=>write(!writing)}>{writing?'Cancel':'Add a Review'}</button>:
        <a className="primary" href="#login">Add a Review</a>}
    </div>}
    <p>{admin?'Approve nature-focused experiences only. Reject personal details, sensitive species locations, unsafe advice and unverified claims. Only approved genuine text and visit dates become public.':'Personal impressions, not scientific records. Dates refer to visits.'}</p>
    {error&&<p role="alert">{error}</p>}
    <p role="status">{message||(!rows&&!error?<Loader/>:'')}</p>
    {!admin&&account?.email&&writing&&<form onSubmit={submit}>
      <label>Visit date<input type="date" name="date" required/></label>
      <label>What stood out about nature here?<textarea name="text" required maxLength={400} rows={3}/></label>
      <label>Review type<select name="demo" defaultValue="" required><option value="">Choose one</option><option value="no">Genuine visit</option><option value="yes">Demo · private</option></select></label>
      <p>Approved genuine reviews show your note and visit date publicly. Omit names, contact details, nests and precise wildlife locations.</p>
      <button className="primary" disabled={busy}>Submit for review</button>
    </form>}
    {rows?.length===0&&<p>{admin?'Nothing to moderate.':'No published member reviews yet.'}</p>}
    {rows?.map((row,i)=><article key={row._id||i}>
      {!admin&&<Author person={row.author}/>}
      <strong>{admin&&row.place+' · '}<time dateTime={row.date}>{row.date}</time></strong>
      <p>{row.text}</p>
      {admin&&<>
        <small>{row.status}{row.demo?' · Private demo':''}{row.own?' · Your submission':''}</small>
        {!row.own&&(row.status==='pending'?['approved','rejected']:row.status==='approved'?['removed']:[]).map(status=>
          <button className="primary" key={status} disabled={busy} onClick={()=>decide(row,status)}>
            {{approved:'Approve',rejected:'Reject',removed:'Remove'}[status]}</button>)}
      </>}
    </article>)}
    {!admin&&<Examples type="Visitor review" place={id}/>}

  </div>;
}
