import { useEffect, useState, type RefObject } from 'react'

type Lens = { width: number; height: number; map: string }

// A neutral RG displacement map bends the image only near the rounded perimeter.
// It is a mathematical surface, not an image of the glass or of the form.
function makeLens(width: number, height: number, radius: number, bevel: number): Lens {
  const factor = Math.min(1, 220 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width * factor))
  canvas.height = Math.max(1, Math.ceil(height * factor))
  const context = canvas.getContext('2d')
  if (!context) return {width,height,map:''}
  const {width:w,height:h}=canvas
  const data = context.createImageData(w,h)
  const r = Math.min(radius,width/2,height/2)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const px=(x+.5)*width/w-width/2
    const py=(y+.5)*height/h-height/2
    const qx=Math.abs(px)-(width/2-r)
    const qy=Math.abs(py)-(height/2-r)
    const ox=Math.max(qx,0),oy=Math.max(qy,0),outside=Math.hypot(ox,oy)
    const distance=outside+Math.min(Math.max(qx,qy),0)-r
    const depth=Math.max(0,-distance)
    const t=Math.min(1,depth/bevel)
    const strength=distance<=0 ? Math.sin(Math.PI*t)*.85 : 0
    let nx=0,ny=0
    if(outside>0) {nx=ox/outside*Math.sign(px);ny=oy/outside*Math.sign(py)}
    else if(qx>qy) nx=Math.sign(px)
    else ny=Math.sign(py)
    const i=(y*w+x)*4
    data.data[i]=Math.round(128-nx*strength*124)
    data.data[i+1]=Math.round(128-ny*strength*124)
    data.data[i+2]=128
    data.data[i+3]=255
  }
  context.putImageData(data,0,0)
  return {width,height,map:canvas.toDataURL('image/png')}
}

// A small bounded cache lets the same login/register geometry reuse its map.
const maps = new Map<string, Lens>()
function cachedLens(width:number,height:number,radius:number) {
  const key=[width,height,radius].join(':')
  const cached=maps.get(key)
  if(cached) return cached
  const result=makeLens(width,height,radius,24)
  if(maps.size>=4) maps.delete(maps.keys().next().value!)
  maps.set(key,result)
  return result
}

export function AuthGlassFilters({panel,active}: {
  panel:RefObject<HTMLDivElement | null>;active:boolean
}) {
  const [lens,setLens]=useState<Lens>()
  useEffect(()=>{
    if (!active || !panel.current) {setLens(undefined);return}
    const surface=panel.current
    const media=window.matchMedia('(min-width: 1000px)')
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
    const reducedTransparency=window.matchMedia('(prefers-reduced-transparency: reduce)')
    // Older engines may not recognize reduced-transparency. Keep the CSS fallback.
    const supported=CSS.supports('backdrop-filter','url(#tf-glass-panel)')
    let previous=''
    let timer=0
    const update=()=>{
      clearTimeout(timer)
      if(!media.matches || reducedMotion.matches || reducedTransparency.matches || !supported) {previous='';setLens(undefined);return}
      timer=window.setTimeout(()=>{
        // Quantize sizes to avoid creating a new map for tiny layout changes.
        const width=Math.round(surface.clientWidth/8)*8,height=Math.round(surface.clientHeight/8)*8
        if(width<100 || height<100) return
        const radius=parseFloat(getComputedStyle(surface).borderTopLeftRadius)||32
        const key=[width,height,radius].join(':')
        if(key===previous) return
        previous=key
        setLens(cachedLens(width,height,radius))
      },180)
    }
    const observer=new ResizeObserver(update)
    observer.observe(surface)
    const queries=[media,reducedMotion,reducedTransparency]
    queries.forEach(q=>q.addEventListener('change',update))
    update()
    return ()=>{observer.disconnect();queries.forEach(q=>q.removeEventListener('change',update));clearTimeout(timer)}
  },[active,panel])
  if(!active || !lens?.map) return null
  return <svg className="authOptics" aria-hidden="true" focusable="false" width="0" height="0">
    <defs>
      <filter id="tf-glass-panel" x="0" y="0" width="100%" height="100%"
        primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
        <feImage href={lens.map} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="lens"/>
        <feDisplacementMap in="SourceGraphic" in2="lens" scale={.08} xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
  </svg>
}
