import type {liveEditor,Peer} from './live-editor'
import {useState,useEffect,useRef} from 'react'
import {History,Users,ChevronLeft} from 'lucide-react'
import {api,errorText} from './api'

type Room={version:number;peers:Peer[]}
type Change={version:number;name:string|null;action:string;title:string;at:string}
type Snapshot={title:string;content:string}
const labels:Record<string,string>={BASE:'Bản đầu kỳ',CREATE:'Tạo tài liệu',EDIT:'Sửa nội dung hoặc định dạng',BOTH:'Đổi tên và sửa nội dung',ARCHIVE:'Lưu trữ',RESTORE:'Khôi phục',RENAME:'Đổi tên'}
export function DocumentRoom({live,url,typingAt,version,receive,clean}:{live:{current:ReturnType<typeof liveEditor>|null};url:string;typingAt:{current:number};version:number;receive:(v:number)=>Promise<void>;clean:(html:string)=>string}){
  const [room,setRoom]=useState<Room>(),[offline,setOffline]=useState(false),[show,toggle]=useState(false)
  const callback=useRef(receive)
  callback.current=receive
  useEffect(()=>{
    let active=true,pending=false
    async function ping(){
      if(pending||document.hidden)return
      pending=true
      try{
        const data=await api<Room>(url+'/presence?typing='+(Date.now()-typingAt.current<2500),'POST',{caret:live.current?.caret()})
        if(active){setRoom(data);setOffline(false);await callback.current(data.version);if(active)live.current?.peers(data.peers)}
      }catch{if(active){setRoom(undefined);setOffline(true)}}finally{pending=false}
    }
    void ping()
    const timer=setInterval(ping,900)
    document.addEventListener('visibilitychange',ping)
    return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',ping)}
  },[url,typingAt])
  return <>
    <div className="doc-room"><Users size={16}/><div aria-live="polite">{offline?'Chưa kết nối được với thành viên':!room?'Đang kết nối…':!room.peers.length?'Chỉ có bạn':room.peers.map(p=><span key={p.id} data-writing={p.typing}>{p.name}{p.typing?' đang gõ…':' đang xem'}</span>)}</div>
      <button type="button" aria-expanded={show} onClick={()=>toggle(!show)}><History size={16}/> Lịch sử</button>
    </div>
    {show&&<Revisions url={url+'/history'} version={Math.max(version,room?.version||0)} clean={clean}/>}
  </>
}
function Revisions({url,version,clean}:{url:string;version:number;clean:(html:string)=>string}){
  const [cursor,setCursor]=useState<number[]>([]),[changes,setChanges]=useState<Change[]>(),[selected,select]=useState<Change>(),[snapshot,setSnapshot]=useState<Snapshot>(),[error,setError]=useState('')
  const endpoint=selected?url+'/'+selected.version:cursor.length?url+'?before='+cursor.at(-1):url
  const refresh=selected||cursor.length?0:version
  useEffect(()=>{
    let active=true
    setError('');setSnapshot(undefined);setChanges(undefined)
    api<Change[]|Snapshot>(endpoint).then(v=>{if(active)Array.isArray(v)?setChanges(v):setSnapshot(v)}).catch(e=>{if(active)setError(errorText(e))})
    return()=>{active=false}
  },[endpoint,refresh])
  return <section className="doc-revisions" aria-label="Lịch sử phiên bản">
    {selected?<button onClick={()=>select(undefined)}><ChevronLeft size={16}/> Tất cả phiên bản · v{selected.version} · {selected.name}</button>:<>
      {cursor.length>0&&<button onClick={()=>setCursor(cursor.slice(0,-1))}>Mới hơn</button>}
      {changes?.map(c=><button key={c.version} onClick={()=>select(c)}><strong>v{c.version} · {c.name||'Tài khoản đã xóa'}</strong><span>{labels[c.action]} · {c.title}</span><time>{new Date(c.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</time></button>)}
      {changes?.length===30&&<button onClick={()=>setCursor([...cursor,changes[29].version])}>Cũ hơn</button>}
      {changes?.length===0&&<p>Đã hết lịch sử.</p>}
    </>}
    {snapshot&&selected&&<article><h3>{snapshot.title}</h3><div dangerouslySetInnerHTML={{__html:clean(snapshot.content)}}/></article>}
    {error||(!changes&&!snapshot?'Đang tải…':'')}
  </section>
}
