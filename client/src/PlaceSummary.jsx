import {useEffect,useState} from 'react';
import {request} from './request';
import Sources from './Sources';
import './placeSummary.css';

const date=value=>new Date(value).toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'});

function Summary({item}){
  const cite=fact=>fact.sourceIds.map(id=>{
    const index=item.sources.findIndex(s=>s.id===id);
    const source=item.sources[index];
    return <a key={id} href={source.url} target="_blank" rel="noreferrer" aria-label={source.title}> [{index+1}]</a>;
  });
  const paragraph=key=>item[key].map(c=><span key={c.chunkId}>{c.text}{cite(c)} </span>);
  const pilot=item.format==='passages';
  return <div className="place-summary">
    <small>AI-generated · {item.reviewedAt?'Last reviewed '+date(item.reviewedAt):'Private draft'}</small>
    <h3>Discover the Place</h3>
    <p>{pilot?paragraph('discover'):<>{item.discover.text}{cite(item.discover)}</>}</p>
    <h3>Environmental Challenges</h3>
    <p>{pilot?paragraph('challenges'):<>{item.challenges.text}{cite(item.challenges)}</>}</p>
    <p><em>{item.limitations}</em></p>
    <h3>Protect &amp; Conserve</h3>
    <p>General advice · {pilot?paragraph('protect'):item.protect}</p>
    <Sources>{item.sources.map((s,i)=><p key={s.id}>
      <a href={s.url} target="_blank" rel="noreferrer">[{i+1}] {s.title} ↗</a>
      <small>{s.publisher} · {s.date||'Undated'}{s.section&&' · '+s.section} · Checked {s.checked}</small>
    </p>)}</Sources>
  </div>;
}

export function ApprovedSummary({id}){
  const [item,set]=useState(undefined);
  useEffect(()=>{
    let active=true;
    request('resources/'+id+'/summary').then(r=>{if(active)set(r)}).catch(()=>{if(active)set(false)});
    return ()=>{active=false};
  },[id]);
  if(item===false)return <p role="status">Reviewed summary unavailable. Showing the curated profile.</p>;
  return <>
    {item?.knowledge&&<details className="summary-panel">
      <summary>Reviewed Gemini field guide · {date(item.knowledge.reviewedAt)}</summary>
      <FieldGuide draft={item.knowledge}/>
    </details>}
    {item?.approved&&<details className="summary-panel">
      <summary>AI-generated overview · Reviewed {date(item.approved.reviewedAt)}</summary>
      <Summary item={item.approved}/>
    </details>}
  </>;
}

export function SummaryAdmin(){
  const [places,set]=useState([]);
  const [id,select]=useState('');
  const [error,fail]=useState('');
  useEffect(()=>{
    Promise.all(['Delhi','Bengaluru'].map(city=>request('resources?city='+city))).then(lists=>lists.flat()).then(rows=>{set(rows);select(rows[0]?.id||'')}).catch(e=>fail(e.message));
  },[]);
  return <section className="summary-admin">
    <h2>Place summaries</h2>
    <p>Generate a private Gemini draft from curated public excerpts. Publishing requires a separate review.</p>
    {error?<p role="alert">{error}</p>:<label>Place<select value={id} onChange={e=>select(e.target.value)}>
      {places.map(p=><option key={p.id} value={p.id}>{p.city} · {p.name}</option>)}</select></label>}
    {id&&<><KnowledgeReview key={'guide-'+id} id={id}/>
      {places.find(p=>p.id===id)?.city==='Delhi'&&<details><summary>Earlier overview workflow and drafts</summary><Review key={id} id={id}/></details>}</>}
  </section>;
}

function Review({id}){
  const base='admin/place-summaries/'+id;
  const [state,set]=useState(null);
  const [checked,check]=useState([]);
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const [message,notify]=useState('');
  useEffect(()=>{request(base).then(set).catch(e=>fail(e.message))},[base]);
  async function act(action){
    wait(true);fail('');notify('');
    try{
      const pilot=state.evidence.library;
      const body=action==='generate'?(pilot?{sources:state.evidence.selected}:{}):{version:state.draft.version};
      if(pilot&&action==='approve')body.checked=checked;
      const result=await request(base+'/'+action,body);
      check([]);
      set({...state,draft:result.draft||null,reviewedAt:result.reviewedAt||state.reviewedAt});
      notify({generate:'Draft ready for review.',approve:'Published to the place profile.',discard:'Draft discarded.'}[action]);
    }catch(e){fail(e.message)}
    finally{wait(false)}
  }
  return <>
    <p role="status">{busy?'Working…':message}</p>
    {error&&<p role="alert">{error}</p>}
    {state&&<>
      <p>{state.reviewedAt?'Published · Last reviewed '+date(state.reviewedAt):'Original profile only'}</p>
      {state.evidence.library?<div className="pilot-review">
        {state.evidence.legacy&&<details className="summary-panel"><summary>Earlier short draft · Private</summary>
          <Summary item={state.evidence.legacy}/>
        </details>}
        {!state.draft&&<fieldset disabled={busy}><legend>Sources for this generation</legend>
          {state.evidence.library.map(s=><label key={s.id}>
            <input type="checkbox" checked={state.evidence.selected.includes(s.id)} onChange={e=>{
              const ids=state.evidence.selected;
              const selected=e.target.checked?[...ids,s.id]:ids.filter(id=>id!==s.id);
              set({...state,evidence:{...state.evidence,selected}});
            }}/>
            <span><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a><br/>{s.publisher} · {s.date||'Undated'} · {s.section}</span>
          </label>)}
        </fieldset>}
      </div>:<details className="summary-panel"><summary>Curated evidence</summary>
        {['discover','challenges'].map(key=><div key={key}><h3>{key==='discover'?'Place facts':'Historical challenges'}</h3>
          {state.evidence[key].map(f=><p key={f.text}>{f.text} {f.sourceIds.map(ref=>
            <a key={ref} target="_blank" rel="noreferrer" href={state.evidence.sources.find(s=>s.id===ref).url}>[{ref}] </a>)}</p>)}
        </div>)}
      </details>}
      {!state.draft?<button className="primary" disabled={busy} onClick={()=>act('generate')}>Generate draft</button>:<>
        <Summary item={state.draft}/>
        <p>Check the cited sources, dates and advice before publishing. Discard the draft if any claim goes beyond its evidence.</p>
        {state.draft.passages&&<div className="pilot-review">
          {Object.entries(state.draft.passages).map(([key,rows])=><fieldset key={key} disabled={busy}>
            <legend>{key==='protect'?'Advice and context':key==='discover'?'Place facts':'Historical challenges'}</legend>
            {state.draft[key].map(c=>{
              const row=rows.find(r=>r.id===c.chunkId);
              const source=state.draft.sources.find(s=>s.id===row.sourceId);
              return <div key={row.id}>
                <p><b>{c.text}</b></p>
                <a href={source.url} target="_blank" rel="noreferrer">{row.id} · {row.date||'Undated'} · {source.section}</a>
                <p>{row.text}</p>
                <label><input type="checkbox" checked={checked.includes(row.id)}
                  onChange={e=>check(e.target.checked?[...checked,row.id]:checked.filter(id=>id!==row.id))}/>
                  {key==='protect'?'Appropriate general advice':'Supported by this passage'}</label>
              </div>;
            })}
          </fieldset>)}
        </div>}
        <div className="filters">
          <button className="primary" disabled={busy||Boolean(state.draft.passages&&checked.length!==state.draft.discover.length+state.draft.challenges.length+state.draft.protect.length)} onClick={()=>act('approve')}>Approve &amp; publish</button>
          <button disabled={busy} onClick={()=>act('discard')}>Discard draft</button>
        </div>
      </>}
    </>}
  </>;
}

function FieldGuide({draft,checked,toggle}){
  return <div className="place-summary">{draft.claims.map(claim=>{
    const source=draft.sources.find(s=>s.id===claim.sourceId);
    const passage=draft.passages?.find(p=>p.id===claim.citation);
    return <section key={claim.topic}>
      <h3>{claim.topic[0].toUpperCase()+claim.topic.slice(1)}</h3>
      <p>{claim.text}</p>
      <a href={source.url} target="_blank" rel="noreferrer">{source.publisher} · {source.title} · {source.date||'Undated'}</a>
      {passage&&<><p>{passage.text}</p>
        <label><input type="checkbox" checked={checked.includes(claim.citation)} onChange={()=>toggle(claim.citation)}/>
          Verified claim, place, date and scope against the source</label></>}
    </section>;
  })}</div>;
}

function KnowledgeReview({id}){
  const path='admin/place-summaries/'+id+'/knowledge';
  const [state,set]=useState(null);
  const [checked,check]=useState([]);
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  useEffect(()=>{request(path).then(set).catch(e=>fail(e.message))},[path]);
  const draft=state?.draft;
  async function decide(action){
    wait(true);fail('');
    try{set(await request(path+'/'+action,{version:draft.version,checked}))}
    catch(e){fail(e.message)}finally{wait(false)}
  }
  return <section className="pilot-review">
    <h3>Field guide · {draft?'Private Gemini draft':state?.reviewedAt?'Published '+date(state.reviewedAt):state?'No pending draft':'Checking…'}</h3>
    {error&&<p role="alert">{error}</p>}
    {state?.failure&&<p role="alert">{state.failure.reason}</p>}
    {draft&&<>
      <p>{draft.model} · {date(draft.createdAt)} · Reject unsupported interpretations, sensitive locations and claims about current abundance.</p>
      <FieldGuide draft={draft} checked={checked} toggle={key=>check(prev=>prev.includes(key)?prev.filter(k=>k!==key):[...prev,key])}/>
      <div className="filters">
        <button className="primary" disabled={busy||checked.length!==draft.claims.length} onClick={()=>decide('approve')}>Approve &amp; publish guide</button>
        <button disabled={busy} onClick={()=>decide('discard')}>Discard guide</button>
      </div>
    </>}
  </section>;
}
