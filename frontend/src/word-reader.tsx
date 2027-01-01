import {useEffect,useRef,useState,useMemo} from 'react'
import {ChevronLeft,ChevronRight,Minus,Plus,Maximize2,Minimize2,MoveHorizontal,ExternalLink} from 'lucide-react'
import zip from '../node_modules/jszip/dist/jszip.min.js?raw'
import renderer from '../node_modules/docx-preview/dist/docx-preview.min.js?raw'
import frame from './word-frame.js?raw'
import './word-reader.css'

function shell(){
  const nonce=crypto.getRandomValues(new Uint32Array(4)).join('')
  const scripts=[zip,renderer,frame].map(s=>'<script nonce="'+nonce+'">'+s.replace(/<\/script/gi,'<\\/script')+'\n</script>').join('')
  return `<!doctype html><html lang="vi"><head><meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; base-uri 'none'; form-action 'none'">
    <style>html{scrollbar-gutter:stable}body{margin:0}#pages{width:max-content;min-width:100%}
    #pages .docx-wrapper{background:none;padding:20px 0;gap:22px}
    #pages .docx-wrapper>section.docx{flex:none;margin:0;min-height:297mm;box-shadow:0 2px 6px #20334424,0 14px 36px #27394610;scroll-margin-top:15px}
    .page-frame{position:absolute;pointer-events:none;z-index:2}</style></head>
    <body><div id="styles"></div><main id="pages"></main>${scripts}</body></html>`
}
export default function WordReader({blob,path,fallback}:{blob:Blob;path:string;fallback:string}){
  const ref=useRef<HTMLIFrameElement>(null),wrap=useRef<HTMLDivElement>(null)
  const [status,set]=useState({page:1,total:0,scale:100}),[failed,fail]=useState(false),[full,expand]=useState(false)
  const source=useMemo(shell,[])
  function send(kind:string,value:number){ref.current?.contentWindow?.postMessage({kind,value},'*')}
  useEffect(()=>{
    function message(e:MessageEvent){
      if(!ref.current||e.source!==ref.current.contentWindow)return
      if(e.data?.kind==='position')set(e.data)
      if(e.data?.kind==='failed')fail(true)
    }
    function fullscreen(){expand(document.fullscreenElement===wrap.current)}
    window.addEventListener('message',message)
    document.addEventListener('fullscreenchange',fullscreen)
    return()=>{window.removeEventListener('message',message);document.removeEventListener('fullscreenchange',fullscreen)}
  },[])
  function zoom(by:number){send('zoom',Math.max(25,Math.min(250,status.scale+by))/100)}
  return <div ref={wrap} className="word-desk">
    <div className="word-tools">
      {!failed&&<><div><button title="Trang trước" disabled={status.page<=1} onClick={()=>send('page',status.page-1)}><ChevronLeft/></button>
        <span>{status.total?status.page+' / '+status.total:'Đang mở…'}</span>
        <button title="Trang sau" disabled={status.page>=status.total} onClick={()=>send('page',status.page+1)}><ChevronRight/></button></div>
      <div><button title="Thu nhỏ" onClick={()=>zoom(-10)}><Minus/></button><button title="Kích thước thật" onClick={()=>send('zoom',1)}>{status.scale}%</button>
        <button title="Phóng to" onClick={()=>zoom(10)}><Plus/></button>
        <button title="Vừa chiều rộng" onClick={()=>send('zoom',0)}><MoveHorizontal/></button></div></>}
      <div>{!location.pathname.startsWith('/reader/')&&<a target="_blank" rel="noopener" href={'/reader'+path}><ExternalLink/> Mở trong tab mới</a>}
      {document.fullscreenEnabled&&<button title={full?'Thoát toàn màn hình':'Toàn màn hình'} onClick={()=>void (full?document.exitFullscreen():wrap.current?.requestFullscreen())?.catch(()=>{})}>{full?<Minimize2/>:<Maximize2/>}</button>}</div>
    </div>
    {failed?<div className="word-basic"><p>Đang hiển thị bản đọc đơn giản.</p><article className="tf-word" dangerouslySetInnerHTML={{__html:fallback}}/></div>:
      <iframe ref={ref} title="Trang tài liệu Word" sandbox="allow-scripts" srcDoc={source} onLoad={async()=>{
        const data=await blob.arrayBuffer()
        ref.current?.contentWindow?.postMessage({kind:'open',data},'*',[data])
      }}/>}
  </div>
}
