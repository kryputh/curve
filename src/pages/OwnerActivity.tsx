import {useEffect,useState} from 'react'
import {RefreshCw} from 'lucide-react'
import {curveFetch} from '../connected/api'
import {Spinner,LoadingScreen} from '../components/ui/spinner-1'

type Snapshot={signups:number;usernames:string[];projects:{name:string;domain:string;owner:string|null;created:string}[];time:string}
export default function OwnerActivity({switchAccount}:{switchAccount:()=>Promise<void>}){
 const [snapshot,set]=useState<Snapshot>()
 const [error,fail]=useState('')
 const [busy,wait]=useState(true)
 const [revision,update]=useState(0)
 useEffect(()=>{
   document.title='Curve'
   const meta=document.querySelector('meta[name="robots"]')
   meta?.setAttribute('content','noindex, nofollow, noarchive')
   const controller=new AbortController()
   let pending=false
   async function read(){
     if(document.hidden){set(undefined);return}
     if(pending)return
     pending=true
     wait(true)
     try{
       const response=await curveFetch('/api/owner/activity',{signal:controller.signal,cache:'no-store'})
       if(!response.ok)throw Error([401,403].includes(response.status)?'Sign in with the Curve owner account.':'Could not refresh activity. Try again.')
       const data=await response.json()
       if(!Array.isArray(data.usernames)||!Array.isArray(data.projects))throw Error('Could not load activity. Try again.')
       if(!controller.signal.aborted&&!document.hidden){
         set({...data,time:new Date().toLocaleTimeString()})
         fail('')
       }
     }catch(e){
       if(!controller.signal.aborted){set(undefined);fail(e instanceof Error?e.message:'Unable to load activity.')}
     }finally{pending=false;if(!controller.signal.aborted)wait(false)}
   }
   void read()
   const timer=setInterval(read,60000)
   document.addEventListener('visibilitychange',read)
   return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',read)}
 },[revision])
 if(!snapshot&&!error)return <LoadingScreen/>
 if(!snapshot)return <main style={{padding:32,textAlign:'center'}}>
   <p role="alert">{error}</p>
   <button onClick={()=>{fail('');update(n=>n+1)}} style={{padding:12}}>Retry</button>
   <button onClick={switchAccount} style={{padding:12}}>Switch account</button>
 </main>
 return <main style={{position:'fixed',inset:0,overflowY:'auto',background:'#f4f6f7',color:'#000',fontFamily:'DM Sans, sans-serif'}}>
   <div style={{maxWidth:620,margin:'auto',padding:'32px 18px'}}>
     <header style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
       <h1 style={{fontSize:26,fontWeight:700}}>Curve activity</h1>
       <button type="button" aria-label="Refresh activity" disabled={busy} onClick={()=>update(n=>n+1)} style={{background:'#c3e648',padding:12,borderRadius:12}}>{busy?<Spinner size={18}/>:<RefreshCw size={18}/>}</button>
     </header>
     {error&&<p role="alert" style={{margin:'24px 0'}}>{error}</p>}
     {snapshot&&<>
       <p aria-live="polite" style={{fontSize:13}}>Updated {snapshot.time}</p>
       <dl style={{display:'flex',margin:'22px 0',background:'#10271d',color:'white',borderRadius:18}}>
         {['Signups','Projects'].map((title,i)=><div key={title} style={{flex:1,padding:20}}>
           <dt>{title}</dt><dd style={{fontSize:38,fontWeight:700,color:i?'#fff':'#c3e648'}}>{i?snapshot.projects.length:snapshot.signups}</dd>
         </div>)}
       </dl>
       <h2 style={{fontSize:18,fontWeight:700}}>Registered users</h2>
       <ul style={{background:'white',borderRadius:16,padding:'0 16px',margin:'10px 0 20px',overflowWrap:'anywhere'}}>
         {snapshot.usernames.map((name,i)=><li key={name} style={{borderTop:i?'1px solid #e1e6e5':'',padding:'12px 0'}}>@{name}</li>)}
       </ul>
       <h2 style={{fontSize:18,fontWeight:700}}>Projects</h2>
       <ul style={{background:'white',borderRadius:16,padding:'0 16px',margin:'10px 0 20px',overflowWrap:'anywhere'}}>
         {!snapshot.projects.length&&<li style={{padding:'20px 0'}}>No projects yet.</li>}
         {snapshot.projects.map((p,i)=><li key={i} style={{borderTop:i?'1px solid #e1e6e5':'',padding:'15px 0'}}>
           <strong>{p.name}</strong><div style={{fontSize:14}}>{p.domain}</div>
           <div style={{fontSize:13,marginTop:6}}>{p.owner||'Unknown owner'} · {new Date(p.created).toLocaleDateString()}</div>
         </li>)}
       </ul>
     </>}
     <button type="button" onClick={switchAccount} style={{textDecoration:'underline',fontSize:14}}>Switch account</button>
   </div>
 </main>
}
