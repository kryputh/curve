import {useEffect,useRef,type ReactNode} from 'react'
import './modern-login-signup.css'

// Draw only the square cells in the supplied shader, at the size of the band.
function Mosaic(){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
   const canvas=ref.current
   const context=canvas?.getContext('2d')
   if(!canvas||!context)return
   const reduced=matchMedia('(prefers-reduced-motion: reduce)')
   const start=performance.now()
   const random=(x:number,y:number)=>{
     const n=Math.tan(Math.hypot(x,y)*0.309016994)*x
     return n-Math.floor(n)
   }
   let timer=0
   function render(){
     clearTimeout(timer)
     if(!canvas||!context||document.hidden)return
     const time=reduced.matches?6:(performance.now()-start)/1000
     const w=canvas.clientWidth,h=canvas.clientHeight
     context.clearRect(0,0,w,h)
     context.fillStyle='#fff'
     for(let x=0;x<w/10;x++)for(let y=0;y<h/10;y++){
       const phase=random(x,y)
       if(time*3<Math.hypot(x-w/20,y-h/20)*.01+phase*.15)continue
       const epoch=Math.floor(time/5+phase+5)
       const n=random(x*epoch,y*epoch)
       context.globalAlpha=n<.3?.3:n<.6?.5:n<.9?.8:1
       context.fillRect(x*10,y*10,3,3)
     }
     if(!reduced.matches)timer=window.setTimeout(render,time<.5?32:250)
   }
   const resize=new ResizeObserver(()=>{
     const scale=Math.min(devicePixelRatio,2)
     canvas.width=canvas.clientWidth*scale
     canvas.height=canvas.clientHeight*scale
     context.setTransform(scale,0,0,scale,0,0)
     render()
   })
   resize.observe(canvas)
   reduced.addEventListener('change',render)
   document.addEventListener('visibilitychange',render)
   return ()=>{resize.disconnect();clearTimeout(timer);reduced.removeEventListener('change',render);document.removeEventListener('visibilitychange',render)}
 },[])
 return <canvas aria-hidden ref={ref}/>
}

export function Portal({children}:{children:ReactNode}){
 return <div className="curve-access"><Mosaic/>
 <a className="access-home" href="/" aria-label="Curve home"><img src="/curve-mark.svg" alt="" width="27"/>curve<span>.</span></a>
 <section>{children}</section></div>
}
