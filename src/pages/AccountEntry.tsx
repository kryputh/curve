import {lazy,useEffect,useState} from 'react'
import {initializeApp} from 'firebase/app'
import {getAuth,GoogleAuthProvider,GithubAuthProvider,onAuthStateChanged,signInWithPopup,signOut} from 'firebase/auth'
import {ArrowRight,Check} from 'lucide-react'
import config from '../connected/firebase-web.json'
import {Portal} from '../components/ui/pro-sign-in-animation'
import {WorkspaceProvider} from '../connected/workspace'
import {curveFetch,useIdentityToken} from '../connected/api'

const auth=getAuth(initializeApp(config))
const Dashboard=lazy(()=>import('../WorkspaceApp'))
const logout=async()=>{await signOut(auth);location.replace('/login')}
const goals=[['web','Website traffic'],['api','API performance'],['both','Both']]
const referrals=[['stellar','Stellar community'],['friend','A teammate'],['social','Social media'],['search','Search'],['other','Other'],['skip','Prefer not to say']]
const messages:Record<string,string>={
 'auth/popup-closed-by-user':'Sign-in canceled. Choose a provider to try again.',
 'auth/popup-blocked':'Allow pop-ups for Curve and try again.',
 'auth/account-exists-with-different-credential':'Use the provider you originally signed up with.',
 'auth/operation-not-allowed':'This provider is not enabled yet.',
 'auth/unauthorized-domain':'This site is not authorized for sign-in yet.',
 'auth/configuration-not-found':'Sign-in is not configured yet.'
}
function Choices({items,value,select}:{items:string[][],value:string,select:(id:string)=>void}){
 return <div className="choices">{items.map(([id,label])=><button type="button" key={id} aria-pressed={id===value} onClick={()=>select(id)}>{label}{id===value&&<Check size={14}/>}</button>)}</div>
}
export default function AccountEntry(){
 const signup=location.pathname==='/signup'
 const [step,setStep]=useState<'loading'|'auth'|'name'|'preferences'|'workspace'|'retry'>('loading')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [name,setName]=useState('')
 const [goal,setGoal]=useState('')
 const [referral,setReferral]=useState('')
 function enter(){
   history.replaceState(null,'',location.pathname==='/app'?location.href:'/app#overview')
   setStep('workspace')
 }
 useEffect(()=>{
   const expire=()=>void logout()
   window.addEventListener('curve:expired',expire)
   let generation=0
   const stop=onAuthStateChanged(auth,async user=>{
     const id=++generation
     if(!user){
       if(location.pathname==='/app')location.replace('/login')
       setStep('auth')
       return
     }
     setStep('loading')
     useIdentityToken(()=>user.getIdToken())
     try{
       const res=await curveFetch('/api/auth/profile')
       if(!res.ok)throw Error()
       const data=await res.json()
       if(id!==generation)return
       if(data.user)enter()
       else setStep('name')
     }catch{
       if(id===generation){setError('Could not load your account. Try again.');setStep('retry')}
     }finally{if(id===generation)setBusy(false)}
   })
   return ()=>{generation++;stop();window.removeEventListener('curve:expired',expire)}
 },[])
 async function login(provider:'google'|'github'){
   setBusy(true);setError('')
   try{await signInWithPopup(auth,provider==='google'?new GoogleAuthProvider():new GithubAuthProvider())}
   catch(e){setBusy(false);setError(messages[(e as {code:string}).code]??'Sign-in failed. Please try again.')}
 }
 async function save(){
   setBusy(true);setError('')
   try{
     const res=await curveFetch('/api/auth/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:name,goal,referral})})
     const data=await res.json()
     if(!res.ok||!data.user){if(res.status===409)setStep('name');setError(data.error||'Could not save your profile.');return}
     enter()
   }catch{setError('Could not reach Curve. Please try again.')}finally{setBusy(false)}
 }
 if(step==='workspace')return <WorkspaceProvider signOut={logout}><Dashboard/></WorkspaceProvider>
 const setup=step==='name'||step==='preferences'
 return <Portal>
  <header><a href="/" aria-label="Curve home"><img src="/curve-wordmark.svg" alt="Curve" width="110"/></a>
  {setup||step==='retry'?<button onClick={logout}>Switch account</button>:<a href={signup?'/login':'/signup'}>{signup?'Sign in':'Create account'} <ArrowRight size={16}/></a>}</header>
  <main key={step}>
   <img className="curve-auth-mark" src="/curve-mark.svg" alt=""/>
   {step==='loading'&&<p role="status">Opening Curve…</p>}
   {step==='retry'&&<button className="continue" onClick={()=>location.reload()}>Retry</button>}
   {step==='auth'&&<>
    <h1>{signup?'Create your account.':'Welcome back.'}</h1>
    <p>{signup?'Start measuring your Stellar project for free.':'Sign in to your Curve workspace.'}</p>
    <button className="social" disabled={busy} onClick={()=>login('google')}><svg width="20" height="20" viewBox="0 0 24 24"><use href="#floo-google"/></svg>Continue with Google</button>
    <button className="social github" disabled={busy} onClick={()=>login('github')}><img width="20" src="/brands/github.svg" alt=""/>Continue with GitHub</button>
   </>}
   {setup&&<><small>Step {step==='name'?1:2} of 2</small>
    {step==='name'?<form onSubmit={e=>{e.preventDefault();setError('');setStep('preferences')}}>
      <h1>Choose a username.</h1><p>This is how your team will see you in Curve.</p>
      <label>Username<input autoFocus required minLength={3} maxLength={48} autoComplete="username" pattern="[a-z0-9][a-z0-9_.\-]{2,47}" title="Use letters, digits, dots, underscores or hyphens. Start with a letter or digit." placeholder="yourname" value={name} onChange={e=>setName(e.target.value.toLowerCase())}/></label>
      <button className="continue">Continue <ArrowRight size={16}/></button>
    </form>:<>
      <h1>Set up Curve.</h1>
      <fieldset><legend>What do you want to measure?</legend><Choices items={goals} value={goal} select={setGoal}/></fieldset>
      <fieldset><legend>How did you hear about us?</legend><Choices items={referrals} value={referral} select={setReferral}/></fieldset>
      <button className="continue" disabled={!goal||!referral||busy} onClick={save}>{busy?'Saving…':'Open workspace'} <ArrowRight size={16}/></button>
      <button disabled={busy} onClick={()=>setStep('name')}>Back</button>
    </>}
   </>}
   {error&&<p role="alert">{error}</p>}
  </main>
 </Portal>
}
