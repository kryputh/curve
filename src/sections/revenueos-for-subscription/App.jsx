import {CurveMarketingHeader} from '../../components/CurveMarketingHeader';
import React,{useState,useEffect,useRef} from 'react';
import './style.css';
function Spark(){return <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.6' strokeLinecap='round' strokeLinejoin='round'><path d='m11 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z'/><path d='M19 2v5M16.5 4.5h5M4 18v4M2 20h4'/></svg>}
function StellarMark({className=''}){return <span className={'mark '+className}><svg viewBox='0 0 24 24' fill='#000000' style={{width:'52%',height:'52%'}} aria-hidden='true'><path d='M12.283 1.85099C10.9262 1.81316 9.57556 2.04775 8.31097 2.54088C7.04637 3.03401 5.89349 3.77568 4.92046 4.72205C3.94744 5.66841 3.17403 6.80025 2.64596 8.05065C2.11789 9.30106 1.84587 10.6446 1.846 12.002C1.846 12.261 1.856 12.518 1.876 12.775C1.90341 13.1384 1.82271 13.5018 1.64406 13.8194C1.4654 14.137 1.19678 14.3947 0.872 14.56L0 15.005V17.079L2.568 15.77L3.4 15.346L4.22 14.929L18.93 7.43299L20.583 6.59099L24 4.84999V2.77599L20.613 4.50399L17.723 5.97699L3.768 13.085C3.72115 12.7249 3.69777 12.3621 3.698 11.999C3.69992 10.5508 4.08015 9.12819 4.80101 7.87214C5.52187 6.61609 6.55837 5.57014 7.80782 4.8379C9.05728 4.10567 10.4764 3.71255 11.9245 3.69748C13.3726 3.68241 14.7996 4.04591 16.064 4.75199L17.718 3.90899L17.965 3.78299C16.3089 2.5812 14.3284 1.90777 12.283 1.85099ZM24 6.92499L5.055 16.571L3.402 17.415L0 19.15V21.222L3.378 19.5L6.268 18.027L20.238 10.91C20.2848 11.2721 20.3082 11.6369 20.308 12.002C20.3071 13.4519 19.927 14.8763 19.2054 16.1338C18.4839 17.3914 17.4459 18.4384 16.1947 19.1708C14.9435 19.9033 13.5224 20.2958 12.0726 20.3093C10.6228 20.3228 9.1947 19.957 7.93 19.248L7.829 19.302L6.036 20.216C7.55093 21.3157 9.34038 21.9752 11.2066 22.1217C13.0729 22.2681 14.9433 21.8958 16.6112 21.0458C18.2792 20.1959 19.6797 18.9014 20.658 17.3054C21.6363 15.7094 22.1544 13.874 22.155 12.002C22.155 11.742 22.145 11.48 22.125 11.222C22.0976 10.8587 22.1782 10.4955 22.3567 10.1779C22.5352 9.8603 22.8035 9.60253 23.128 9.43699L24 8.99199V6.92499Z'/></svg></span>}
function Pixels(){let ref=useRef();useEffect(()=>{let c=ref.current,ctx=c.getContext('2d'),frame,last=0,w,h,a;const resize=()=>{w=c.width=c.parentElement.clientWidth;h=c.height=844;a=Array.from({length:Math.ceil(w/5)*Math.ceil(h/5)},()=>Math.random()*.7)};resize();let obs=new ResizeObserver(resize);obs.observe(c.parentElement);function draw(t){if(t-last>45){let dt=(t-last)/1000;last=t;ctx.clearRect(0,0,w,h);let rows=Math.ceil(h/5);for(let i=0;i<a.length;i++){if(Math.random()<.12*Math.min(dt,1))a[i]=Math.random()*.7;ctx.fillStyle=`rgba(255,255,255,${a[i]})`;ctx.fillRect(Math.floor(i/rows)*5,(i%rows)*5,2,2)}}frame=requestAnimationFrame(draw)}frame=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(frame);obs.disconnect()}},[]);return <div className='pixels'><canvas ref={ref}/></div>}

const screens = [
  ['overview', 'Overview'],
  ['web-analytics', 'Web analytics'],
  ['api-analytics', 'API telemetry'],
  ['data-confidence', 'Data confidence'],
  ['projects', 'Projects'],
]

function Showcase(){
  const [index,setIndex] = useState(0)
  const [manual,setManual] = useState(false)
  const touch = useRef(null)
  const [slug,label] = screens[index]
  useEffect(()=>{
    const tab = document.getElementById('preview-'+slug)
    const list = tab?.parentElement
    if(list && list.scrollWidth>list.clientWidth){
      list.scrollLeft += tab.getBoundingClientRect().left-list.getBoundingClientRect().left
        -(list.clientWidth-tab.clientWidth)/2
    }
  },[slug])
  useEffect(()=>{
    if(manual || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setTimeout(()=>setIndex((index+1)%screens.length),7000)
    return ()=>clearTimeout(id)
  },[manual,index])
  function select(i){
    setManual(true)
    setIndex((i+screens.length)%screens.length)
  }
  return <div className="curve-preview" style={{'--duration':'7s'}}>
    <div className="tablist" role="tablist" aria-label="Product features" onFocus={()=>setManual(true)}>
      {screens.map(([id,title],i)=><button key={id} id={'preview-'+id} role="tab" aria-selected={index===i}
        aria-controls="curve-screen" tabIndex={index===i?0:-1} className={index===i?'active':''}
        onClick={()=>select(i)} onKeyDown={e=>{
          const next={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:screens.length-1}[e.key]
          if(next===undefined)return
          e.preventDefault()
          select(next)
          e.currentTarget.parentElement.children[(next+screens.length)%screens.length].focus()
        }}>{title}{index===i&&<i className={manual?'full':'progress'}/>}</button>)}
    </div>
    <div role="tabpanel" aria-labelledby={'preview-'+slug} id="curve-screen"
      onTouchStart={e=>touch.current=e.touches[0]} onTouchEnd={e=>{
        if(!touch.current)return
        const dx=e.changedTouches[0].clientX-touch.current.clientX
        if(Math.abs(dx)>Math.max(45,Math.abs(e.changedTouches[0].clientY-touch.current.clientY)))select(index-Math.sign(dx))
        touch.current=null
      }}>
      <img src={'/preview/'+slug+'.png'} width="1366" height="768" alt={'Curve '+label+' dashboard with example project data'}/>
    </div>
  </div>
}

export default function App(){return <><CurveMarketingHeader/><main id='traffic-hero'><div className='hero-copy'><a className='announcement' href='https://github.com/kryputh/curve/tree/curve-launch-20261221/docs'><span>New</span>Know your Stellar app traffic <i>›</i></a><div className='intro'><h1>Know your<br/><span className='gradient'>Stellar</span><span className='hero-icon'><StellarMark/></span><span className='apps'>app</span></h1><div className='intro-right'><p>Track visits, spot slow API endpoints and share usage reports for your Stellar project. Free to use.</p><div className='hero-actions'><a className='button primary' href='/signup'>Get started</a><a className='button' href='#curve-analytics'>Explore analytics</a></div></div></div></div><div className='hero-band'><div className='aurora'/><Pixels/><div className='notch'><svg viewBox='0 0 63.436 49.48'><path d='M0 0C10.626 0 20.459 5.621 25.851 14.777L37.585 34.703C42.977 43.859 52.81 49.48 63.436 49.48V0Z'/></svg><p><span><Spark/></span>Built for teams on Stellar</p><svg viewBox='0 0 64.584 49.48'><path d='M0 49.48C10.202 49.48 19.704 44.296 25.226 35.717L39.358 13.763C44.88 5.184 54.382 0 64.584 0H0Z'/></svg></div><div className='art'><Showcase/></div></div></main></>}
