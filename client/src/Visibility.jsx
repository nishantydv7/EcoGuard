import {createContext,useContext,useEffect,useState} from 'react';
import {Ellipsis} from 'lucide-react';
import {request} from './request';
import {registerPull} from './PullRefresh';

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
      const {people,rows,manage}=await request('community/posts');
      const hidden=manage&&page==='admin'?await request('owner/visibility'):[];
      if(active&&latest===n)set({manage,hidden,demoPeople:people,
        examples:rows.map(row=>({...row,author:people[row.author]}))});
    }
    const remove=registerPull(load);
    load().catch(()=>{if(active)set({...empty,error:true})});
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

export function PostMenu({id,restore=false}){
  const {manage,hidden,changed}=usePosts();
  const [busy,wait]=useState(false),[error,fail]=useState('');
  if(!id||!manage)return null;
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
    <summary aria-label="Post visibility"><Ellipsis size={20}/></summary>
    <button type="button" disabled={busy} onClick={toggle}>{isHidden?'Restore':'Hide from public'}</button>
    {error&&<p role="alert">{error}</p>}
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
