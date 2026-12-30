import {createContext,useContext,useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {Ellipsis,Trash2} from 'lucide-react';
import {request} from './request';
import {registerPull,singleFlight} from './PullRefresh';

const empty={demoPeople:[],examples:[],manage:false,hidden:[]};
const Posts=createContext(empty);
export const usePosts=()=>useContext(Posts);

export function PostProvider({page,children}){
  const [needed,enable]=useState(page!=='map');
  const [data,set]=useState(empty);
  const [version,refresh]=useState(0);
  useEffect(()=>{
    if(!needed||!['community','map','nature','admin'].includes(page))return;
    let active=true,latest=0;
    async function load(){
      const n=++latest;
      const {people,rows,manage}=await request(page==='community'&&!navigator.connection?.saveData?'community/posts?feed=1':'community/posts');
      const hidden=manage&&page==='admin'?await request('owner/visibility'):[];
      if(active&&latest===n)set({manage,hidden,demoPeople:people,
        examples:rows.map(row=>({...row,author:people[row.author]}))});
    }
    const refresh=singleFlight(load);
    const remove=registerPull(refresh);
    refresh().catch(()=>{if(active)set({...empty,error:true})});
    return ()=>{active=false;remove()};
  },[page,version,needed]);
  function changed(key,hidden){
    if(page==='admin'){
      refresh(v=>v+1);
    }else{
      set(d=>({...d,examples:d.examples.filter(row=>row.postId!==key)}));
      refresh(v=>v+1);
    }
  }
  return <Posts.Provider value={{...data,changed,version,enable}}>{children}</Posts.Provider>;
}

export function PostMenu({id,restore=false,owned=false,label="Post actions",onDelete}){
  const {manage,hidden,changed}=usePosts();
  const [busy,wait]=useState(false),[error,fail]=useState('');
  const [confirming,confirm]=useState(false);
  if(!id||(!manage&&!owned))return null;
  const [kind,key]=id.split(':');
  const report=kind==='report';
  async function remove(){
    if(busy)return;
    wait(true);fail('');
    try{
      await request((report?'reports/':'contributions/')+key+'/delete',{confirm:true});
      confirm(false);
      if(onDelete)onDelete();else changed(id,true);
    }catch(err){fail(err.message)}
    finally{wait(false)}
  }
  const isHidden=restore||hidden.some(post=>post.key===id);
  async function toggle(e){
    const menu=e.currentTarget.closest('details');
    wait(true);fail('');
    try{
      await request('owner/visibility',{key:id,hidden:!isHidden});
      menu.open=false;
      changed(id,!isHidden);
    }catch(err){fail(err.message)}
    finally{wait(false)}
  }
  return <details className="post-options" onKeyDown={e=>{
    if(e.key==='Escape'){e.stopPropagation();e.currentTarget.open=false;e.currentTarget.firstChild.focus()}
  }}>
    <summary aria-label={label}><Ellipsis size={20}/></summary>
    {manage&&<button type="button" disabled={busy} onClick={toggle}>{isHidden?'Restore':'Hide from public'}</button>}
    {owned&&<button type="button" className="delete-action" onClick={e=>{
      e.currentTarget.closest('details').open=false;fail('');confirm(true)
    }}>Delete</button>}
    {confirming&&createPortal(<dialog className="delete-dialog" aria-label="Confirm deletion"
      ref={node=>{if(node&&!node.open)node.showModal()}}
      onKeyDown={e=>e.stopPropagation()} onCancel={e=>{if(busy)e.preventDefault()}}
      onClose={e=>{e.stopPropagation();confirm(false);fail('')}}>
      <Trash2 size={22}/><h2>Delete this {report?'report':'contribution'}?</h2>
      <p>This permanently deletes your post{report?'':' and its photos'}. This cannot be undone.</p>
      {error&&<p role="alert">{error}</p>}
      <div><button type="button" disabled={busy} onClick={e=>e.currentTarget.closest('dialog').close()}>Cancel</button>
      <button type="button" disabled={busy} onClick={remove}>{busy?'Deleting…':'Delete'}</button></div>
    </dialog>,document.body)}
    {!confirming&&error&&<p role="alert">{error}</p>}
  </details>;
}

export function HiddenPosts(){
  const {hidden}=usePosts();
  return <section><h2>Hidden posts</h2>
    <p>Restoring removes the visibility restriction. Normal approval and privacy rules still apply.</p>
    {!hidden.length&&<p>No hidden posts.</p>}
    {hidden.map(post=><article key={post.key}>
      <PostMenu id={post.key} restore/>
      <small>{post.demo?'Demo · ':''}{post.type} · {post.area||post.date}</small>
      <h3>{post.title}</h3>
    </article>)}
  </section>;
}
