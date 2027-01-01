import { useEffect, useRef, type ReactNode } from 'react'

export function ViewMotion({scene,children}:{scene:string;children:ReactNode}){
  const node=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!node.current?.animate)return
    const animation=node.current.animate([{opacity:.62},{opacity:1}],{duration:190,easing:'ease-out'})
    return ()=>animation.cancel()
  },[scene])
  return <div className="tf-view-motion" ref={node}>{children}</div>
}
