import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

interface SpinnerProps extends ComponentProps<'div'> {
  size?: number
  invert?: boolean
  disabled?: boolean
}

export function Spinner({ size=16, invert, disabled, className, style, ...props }: SpinnerProps) {
  if (disabled) return null
  return <div role="status" aria-label="Loading" className={cn('relative shrink-0',className)}
    style={{width:size,height:size,...style}} {...props}>
    {[0,1,2,3,4].map(i=><div key={i} className="absolute inset-0 flex animate-spin justify-center motion-reduce:animate-none"
      style={{animationDelay:(i*100-1000)+'ms',rotate:'0deg'}}>
      <div style={{backgroundColor:invert?'var(--background)':'var(--foreground)',width:size*.2,height:size*.075,borderRadius:9999}}/>
    </div>)}
  </div>
}

export function LoadingScreen(){
  return <div style={{position:'fixed',inset:0,display:'grid',placeItems:'center',background:'#fff',zIndex:10000}}>
    <Spinner size={50} aria-label="Loading workspace" style={{'--foreground':'#000'} as React.CSSProperties}/>
  </div>
}
