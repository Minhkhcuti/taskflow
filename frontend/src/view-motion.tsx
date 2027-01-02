import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function ViewMotion({scene,children}:{scene:string;children:ReactNode}){
  const node=useRef<HTMLDivElement>(null)
  const previous=useRef(scene)
  useLayoutEffect(()=>{
    // Animate navigation, not initial mounts, query refreshes or typing.
    if(previous.current===scene)return
    previous.current=scene
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!node.current?.animate)return
    const animation=node.current.animate(
      [{opacity:.35,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:260,easing:'cubic-bezier(.2,.75,.25,1)'}
    )
    return ()=>animation.cancel()
  },[scene])
  return <div className="tf-view-motion" ref={node}>{children}</div>
}
