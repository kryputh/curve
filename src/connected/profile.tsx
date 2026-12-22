import {createContext,useContext,useRef,useState,type ReactNode} from 'react'
import {AppDialog} from '../components/AppDialog'
import {Spinner} from '../components/ui/spinner-1'
import {api} from './api'

type Profile={photo:string|null;fallback:string|null;save:(photo:string|null)=>Promise<void>}
const Context=createContext<Profile|null>(null)

export function ProfileProvider({initial,fallback,children}:{initial:string|null;fallback:string|null;children:ReactNode}){
  const [photo,setPhoto]=useState(initial)
  async function save(next:string|null){
    await api('/api/auth/profile/photo',{method:'PUT',body:JSON.stringify({photo:next})})
    setPhoto(next)
  }
  return <Context.Provider value={{photo,fallback,save}}>{children}</Context.Provider>
}

async function resize(file:File){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)
    throw Error('Choose a JPG, PNG or WebP file up to 8 MB.')
  const image=await createImageBitmap(file).catch(()=>{throw Error('Could not read that image.')})
  try{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const ctx=canvas.getContext('2d')
    if(!ctx)throw Error('Photo processing is unavailable.')
    const size=Math.min(image.width,image.height)
    ctx.fillStyle='white'
    ctx.fillRect(0,0,256,256)
    ctx.drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,256,256)
    return canvas.toDataURL('image/jpeg',.9)
  }finally{image.close()}
}

export function useAccountPhoto(){
  const profile=useContext(Context)
  return profile?.photo || profile?.fallback || undefined
}
export function AccountPhoto({account}:{account?:{name:string}}){
  const profile=useContext(Context)
  const file=useRef<HTMLInputElement>(null)
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState<string|null>()
  const [failed,setFailed]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const initials=account?.name.slice(0,2).toUpperCase()
  if(!profile)return <div className="session-avatar">{account?initials:<img src="/avatars/kryputh.png" alt="Kryputh" width="30" height="30"/>}</div>
  const render=(url?:string|null)=>url&&url!==failed?<img referrerPolicy="no-referrer" src={url} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}} onError={()=>setFailed(url)}/>:initials
  async function perform(action:()=>Promise<void>){
    setError('');setBusy(true)
    try{await action()}catch(e){setError(e instanceof Error?e.message:'Unable to save your photo.')}
    finally{setBusy(false)}
  }
  return <>
    <button type="button" className="session-avatar" aria-label="Change profile picture" title="Change profile picture"
      style={{cursor:'pointer',padding:0,overflow:'hidden'}} onClick={()=>{setDraft(undefined);setError('');setOpen(true)}}>
      {render(profile.photo??profile.fallback)}
    </button>
    <AppDialog title="Profile picture" open={open} onClose={()=>setOpen(false)}>
      <div style={{display:'grid',justifyItems:'center',gap:16,padding:24,background:'white',color:'black'}}>
        <div style={{display:'grid',placeItems:'center',width:104,height:104,borderRadius:'50%',overflow:'hidden',background:'#c3e648',fontSize:30}}>
          {render((draft===undefined?profile.photo:draft)??profile.fallback)}
        </div>
        <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Choose picture" onChange={event=>{
          const chosen=event.target.files?.[0]
          event.target.value=''
          if(chosen)void perform(async()=>setDraft(await resize(chosen)))
        }}/>
        <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
          <button className="wu-button" disabled={busy} onClick={()=>file.current?.click()}>Choose photo</button>
          {(profile.photo||draft)&&<button className="wu-button" disabled={busy} onClick={()=>{setDraft(null);setError('')}}>Use default</button>}
          <button className="wu-button" style={{background:'#c3e648',color:'black'}} disabled={busy||draft===undefined||draft===profile.photo} onClick={()=>{
            if(draft!==undefined)void perform(async()=>{await profile.save(draft);setOpen(false)})
          }}>{busy?<Spinner/>:'Save'}</button>
        </div>
        <span style={{fontSize:12}}>JPG, PNG or WebP up to 8 MB</span>
        {error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
      </div>
    </AppDialog>
  </>
}
