import {conversationTime} from './conversationTime';
import {useEffect,useState} from 'react';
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
export default function Messages({query,refresh}){
  const params=new URLSearchParams(query), to=params.get('to'), thread=params.get('thread');
  const [data,set]=useState(null),[error,fail]=useState(''),[busy,wait]=useState(false),[note,say]=useState('');
  const path='messages/thread/'+encodeURIComponent(thread);
  async function load(){
    if(thread){
      const next=await request(path,{action:'open'});
      set(next);refresh();
    }else if(to){
      const next=await request('messages/contact/'+encodeURIComponent(to));
      if(next.thread){location.replace('#messages?thread='+next.thread);return}
      if(!next.name)throw Error('Messaging unavailable.');
      set(next);
    }else{set(await request('messages'));refresh()}
  }
  async function run(action,text,form){
    if(busy)return;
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
      if(action==='send')form.reset();
      await load();
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  useEffect(()=>{run()},[]);
  const button=(key,label)=><button disabled={busy} onClick={()=>run(key)}>{label}</button>;
  return <main className="inbox">
    <div className="chat-row inbox-top">{thread||to?<a href="#messages">← Messages</a>:<h1>Messages</h1>}{button(null,'Refresh')}</div>
    {error&&<p role="alert">{error} <a href="#profile">My Profile</a></p>}
    <p role="status">{note}</p>
    {data?.rows&&<>
      <label className="chat-opt"><input type="checkbox" checked={data.allow} disabled={busy} onChange={()=>run('preferences')}/> Allow message requests</label>
      <p>Only verified members with public aliases can start chats. Turning this off stops new requests. Block a member to stop an existing chat.</p>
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
      <h1>{data.name}</h1>
      {thread&&<>
        <div className="chat-row">{data.blocked?button('unblock','Unblock'):button('block','Block')}
          {data.entries.some(m=>!m.mine)&&button('report','Report abuse privately')}</div>
        <div className="thread" ref={node=>{if(node)node.scrollTop=node.scrollHeight}}>
          {data.entries.map((m,i)=><div key={i} className={m.mine?'mine':''}><small>{m.mine?'You':data.name} · {time(m.at)}</small>{m.text}</div>)}
        </div>
        {data.canRespond&&button('accept','Accept')}
        {data.incoming&&data.state==='pending'&&!data.blocked&&button('decline','Decline')}
        {!data.canSend&&!data.canRespond&&<p>{data.blocked?'Blocked':data.state==='pending'?'Request pending':'Messaging unavailable'}</p>}
      </>}
      {(data.canSend||!thread)&&<form onSubmit={e=>{e.preventDefault();run(thread?'send':'request',e.currentTarget.elements.text.value,e.currentTarget)}}>
        <label>{thread?'Message':'Introduce yourself · one request only'}<textarea disabled={busy} name="text" required maxLength={1000}/></label>
        <button disabled={busy}>{thread?'Send':'Send request'}</button>
      </form>}
    </>}
  </main>;
}
