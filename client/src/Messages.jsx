import {Loader} from './PullRefresh';
import {conversationTime} from './conversationTime';
import {ArrowLeft,EllipsisVertical,RefreshCw,Send,Settings2} from 'lucide-react';
import {usePullData} from './PullRefresh';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {request} from './request';
import './messages.css';

export function ChatLink({slug}){
  const [contact,set]=useState(null);
  useEffect(()=>{
    let active=true;
    request('messages/contact/'+slug).then(result=>{if(active)set(result)}).catch(()=>{});
    return ()=>{active=false};
  },[slug]);
  return contact?.name?<a className="primary" href={'#messages?'+(contact.thread?'thread='+contact.thread:'to='+slug)}>Chat</a>:null;
}

const time=value=>new Date(value).toLocaleString();
export default function Messages({query,refresh,incoming}){
  const params=new URLSearchParams(query), to=params.get('to'), thread=params.get('thread');
  const [data,set]=useState(null),[error,fail]=useState(''),[busy,wait]=useState(false),[note,say]=useState('');
  const generation=useRef(0),history=useRef(null),box=useRef(null), menu=useRef(null), bottom=useRef(true);
  const chat=!!(thread||to);
  usePullData(!chat&&!busy?async()=>{await load();fail('')}:null);
  useLayoutEffect(()=>{
    if(!chat)return;
    const viewport=window.visualViewport;
    const resize=()=>{
      box.current.style.height=(viewport?.height||innerHeight)+'px';
      box.current.style.top=(viewport?.offsetTop||0)+'px';
      if(bottom.current&&history.current)history.current.scrollTop=history.current.scrollHeight;
    };
    resize();
    viewport?.addEventListener('resize',resize);
    viewport?.addEventListener('scroll',resize);
    return ()=>{viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize)};
  },[chat]);
  useLayoutEffect(()=>{
    if(history.current&&bottom.current)history.current.scrollTop=history.current.scrollHeight;
  },[data]);
  const path='messages/thread/'+encodeURIComponent(thread);
  async function load(){
    const revision=++generation.current;
    if(thread){
      const next=await request(path,{action:'open'});
      set(next);refresh();
    }else if(to){
      const next=await request('messages/contact/'+encodeURIComponent(to));
      if(next.thread){location.replace('#messages?thread='+next.thread);return}
      if(!next.name)throw Error('Messaging unavailable.');
      set(next);
    }else{
      const inbox=await request('messages');
      if(revision===generation.current){set(inbox);refresh()}
    }
  }
  async function run(action,text,form){
    if(busy)return;
    menu.current?.removeAttribute('open');
    wait(true);fail('');say('');
    try{
      if(action==='request'){
        const result=await request('messages/request',{slug:to,text});
        location.hash='messages?thread='+result.id;
        return;
      }
      if(action==='preferences')await request('messages/preferences',{allow:!data.allow});
      else if(action)await request(path,{action,text});
      if(action==='report')say('Report saved privately.');
      if(action==='send'){bottom.current=true;form.reset();form.elements.text.focus()}
      await load();
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  useEffect(()=>{run()},[]);
  useEffect(()=>{
    if(data&&!busy&&!document.hidden&&(!chat||thread&&incoming&&bottom.current))run();
  },[incoming]);
  const button=(key,label)=><button disabled={busy} onClick={()=>run(key)}>{label}</button>;
  const refreshButton=<button type="button" aria-label="Refresh messages" disabled={busy} onClick={()=>run()}><RefreshCw size={18}/></button>;
  return <main ref={box} className={chat?'inbox dedicated-chat':'inbox'}>
    {chat?<div className="chat-bar">
      <a href="#messages" aria-label="Back to Messages"><ArrowLeft/></a>
      {data?.avatar?<img alt="" src={data.avatar}/>:<span className="avatar">{data?.name?.[0]||'…'}</span>}
      <h1>{data?.name||'Conversation'}</h1>
      {refreshButton}
      {data?.entries&&<details ref={menu} onKeyDown={e=>{if(e.key==='Escape')menu.current.open=false}}>
        <summary aria-label="Conversation options"><EllipsisVertical/></summary>
        <div>{data.blocked?button('unblock','Unblock'):button('block','Block')}
          {data.entries.some(m=>!m.mine)&&button('report','Report abuse privately')}</div>
      </details>}
    </div>:<div className="chat-row inbox-top"><h1>Messages</h1>
      {data?.rows&&<details ref={menu} className="requests" onKeyDown={e=>{if(e.key==='Escape')menu.current.open=false}}>
        <summary aria-label="Message request settings"><Settings2 size={20}/></summary>
        <div><label style={{display:'flex',gap:8,alignItems:'center'}}><input type="checkbox" style={{width:'auto'}} disabled={busy} checked={!!data.allow} onChange={()=>run('preferences')}/>Allow message requests</label>
          <p>Verified members with public aliases only. Existing chats stay open unless blocked.</p></div>
      </details>}{refreshButton}</div>}
    {error&&<p role="alert">{error} <a href="#profile">My Profile</a></p>}
    {!data&&!error&&<Loader/>}
    {note&&<p role="status">{note}</p>}
    {data?.rows&&<>
      {!data.alias&&<a href="#profile">Choose a public alias in My Profile to connect.</a>}
      <h2>Conversations</h2>
      {!data.rows.length&&<p>No conversations yet.</p>}
      {data.rows.map(row=><a className="conversation" key={row.id} href={'#messages?thread='+row.id}>
        {row.avatar?<img src={row.avatar} alt=""/>:<span className="avatar">{row.name.slice(0,1)}</span>}
        <span><b>{row.name}</b><small>{row.blocked?'Blocked':row.state==='pending'?(row.incoming?'Message request':'Request sent'):row.state==='declined'?'Declined':row.preview}</small></span>
        <span><time dateTime={row.at||row.updated} title={time(row.at||row.updated)}>{conversationTime(row.at||row.updated)}</time>
        {!!row.unread&&<strong aria-label={row.unread+' unread'}>{row.unread}</strong>}</span></a>)}
    </>}
    {data&&!data.rows&&<>
      <div className="thread" ref={history} role="log" aria-label="Message history"
        onScroll={({currentTarget:el})=>{bottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<56}}>
        {data.entries?.map((m,i)=>{
          const date=new Date(m.at),day=date.toDateString();
          const first=!i||new Date(data.entries[i-1].at).toDateString()!==day;
          return <div key={i} className="message-line">
            {first&&<div className="day-label">{day===new Date().toDateString()?'Today':conversationTime(m.at)}</div>}
            <div className={m.mine?'bubble mine':'bubble'}>{m.text}<time dateTime={m.at} title={time(m.at)}>
              {date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</time></div>
          </div>;
        })}
      </div>
      {thread&&<div className="chat-decisions">
        {data.canRespond&&button('accept','Accept')}
        {data.incoming&&data.state==='pending'&&!data.blocked&&button('decline','Decline')}
        {!data.canSend&&!data.canRespond&&<p>{data.blocked?'Blocked':data.full?'Conversation full · 500 messages':data.state==='pending'?'Request pending':'Messaging unavailable'}</p>}
      </div>}
      {(data.canSend||!thread)&&<form onSubmit={e=>{e.preventDefault();run(thread?'send':'request',e.currentTarget.elements.text.value,e.currentTarget)}}>
        <textarea aria-label="Message" placeholder={thread?'Message':'Introduce yourself · one request only'} rows={1} readOnly={busy} name="text" required maxLength={1000}/>
        <button disabled={busy} aria-label={thread?'Send':'Send request'}><Send size={20}/></button>
      </form>}
    </>}
  </main>;
}
