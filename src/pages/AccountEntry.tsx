import {Spinner,LoadingScreen} from '@/components/ui/spinner-1'
import {ProfileProvider} from '../connected/profile'
﻿import {lazy,useEffect,useState} from 'react'
import {initializeApp} from 'firebase/app'
import {getAuth,GoogleAuthProvider,GithubAuthProvider,onAuthStateChanged,signInWithPopup,signOut} from 'firebase/auth'
import {ArrowRight,Check} from 'lucide-react'
import config from '../connected/firebase-web.json'
import {Portal} from '../components/ui/modern-login-signup'
import {WorkspaceProvider,type Account} from '../connected/workspace'
import {curveFetch,useIdentityToken} from '../connected/api'

const auth=getAuth(initializeApp(config))
const loadDashboard=()=>import('../WorkspaceApp')
const Dashboard=lazy(loadDashboard)
const Activity=lazy(()=>import('./OwnerActivity'))
const Landing=lazy(()=>import('./LandingPage'))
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
 const [step,setStep]=useState<'activity'|'landing'|'loading'|'auth'|'name'|'preferences'|'workspace'|'retry'>('loading')
 const [busy,setBusy]=useState(false)
 const [provider,setProvider]=useState('')
 const [photo,setPhoto]=useState<string|null>(null)
 const [error,setError]=useState('')
 const [name,setName]=useState('')
 const [goal,setGoal]=useState('')
 const [referral,setReferral]=useState('')
 const [account,setAccount]=useState<Account>()
 function enter(user:Account){
   setAccount(user)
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
       if(location.pathname==='/app'){location.replace('/login');return}
       if(['/', '/landing'].includes(location.pathname)){setStep('landing');return}
       setStep('auth')
       return
     }
     setStep('loading')
     useIdentityToken(()=>user.getIdToken())
     if(location.pathname.replace(/\/$/,'')==='/onlykryputhviewQ'){setStep('activity');return}
     void loadDashboard().catch(()=>{})
     try{
       const res=await curveFetch('/api/auth/profile')
       if(res.status===401&&generation===id){void logout();return}
       if(!res.ok)throw Error()
       const data=await res.json()
       if(id!==generation)return
       setPhoto(data.photo??null)
       if(data.user)enter(data.user)
       else setStep('name')
     }catch{
       if(id===generation){setError('Could not load your account. Try again.');setStep('retry')}
     }finally{if(id===generation)setBusy(false)}
   })
   return ()=>{generation++;stop();window.removeEventListener('curve:expired',expire)}
 },[])
 async function login(provider:'google'|'github'){
   setProvider(provider);setBusy(true);setError('')
   try{await signInWithPopup(auth,provider==='google'?new GoogleAuthProvider():new GithubAuthProvider())}
   catch(e){setBusy(false);setError(messages[(e as {code:string}).code]??'Sign-in failed. Please try again.')}
 }
 async function save(){
   setBusy(true);setError('')
   try{
     const res=await curveFetch('/api/auth/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:name,goal,referral})})
     const data=await res.json()
     if(!res.ok||!data.user){if(res.status===409)setStep('name');setError(data.error||'Could not save your profile.');return}
     enter(data.user)
   }catch{setError('Could not reach Curve. Please try again.')}finally{setBusy(false)}
 }
 if(step==='activity')return <Activity key={auth.currentUser?.uid} switchAccount={()=>signOut(auth)}/>
 if(step==='landing')return <Landing/>
 if(step==='loading')return <LoadingScreen/>
 if(step==='workspace')return <ProfileProvider key={auth.currentUser?.uid} initial={photo} fallback={auth.currentUser?.photoURL??null}>
   <WorkspaceProvider initialUser={account} signOut={logout}><Dashboard/></WorkspaceProvider>
 </ProfileProvider>
 const setup=step==='name'||step==='preferences'
 return <Portal>

  <main key={step}>
   <img className="curve-auth-mark" src="/curve-mark.svg" alt=""/>

   {step==='retry'&&<button className="continue" onClick={()=>location.reload()}>Retry</button>}
   {step==='auth'&&<>
    <h1>{signup?'Create your account':'Sign in to Curve'}</h1>
    <p>{signup?'Start measuring your Stellar project for free.':'Sign in to your Curve workspace.'}</p>
    <button className="social" disabled={busy} onClick={()=>login('google')}>{busy&&provider==='google'?<Spinner size={18} invert/>:<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.8 2.9-4.4 2.9-7.5Z" />
          <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2.1 1-3.4 1a5.9 5.9 0 0 1-5.5-4.1H3.1v2.7A10 10 0 0 0 12 22Z" />
          <path fill="#FBBC05" d="M6.5 13.9a6 6 0 0 1 0-3.8V7.4H3.1a10 10 0 0 0 0 9.2l3.4-2.7Z" />
          <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A9.8 9.8 0 0 0 3.1 7.4l3.4 2.7A5.9 5.9 0 0 1 12 6Z" />
        </svg>}Continue with Google</button>
    <button className="social github" disabled={busy} onClick={()=>login('github')}>{busy&&provider==='github'?<Spinner size={18} invert/>:<img width="18" src="/brands/github.svg" alt=""/>}Continue with GitHub</button>
    <footer>{signup?'Already have an account?':'New to Curve?'} <a href={signup?'/login':'/signup'}>{signup?'Sign in':'Create account'}</a></footer>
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
      <button className="continue" disabled={!goal||!referral||busy} onClick={save} aria-busy={busy}>Open workspace {busy?<Spinner size={18}/>:<ArrowRight size={16}/>}</button>
      <button disabled={busy} onClick={()=>setStep('name')}>Back</button>
    </>}
   </>}
   {(setup||step==='retry')&&<button className="switch" disabled={busy} onClick={logout}>Switch account</button>}
   {error&&<p role="alert">{error}</p>}
  </main>
 </Portal>
}
