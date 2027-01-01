import {zipSync,unzipSync,strToU8} from 'fflate'
import {cache,uploadFile,errorText} from './api'
import {useEffect,useState} from 'react'

// Read only the requested XML parts. No formulas, scripts or outbound relationships run.
async function archive(blob:Blob){
  const bytes=await blob.arrayBuffer(), view=new DataView(bytes)
  const u16=(n:number)=>view.getUint16(n,true),u32=(n:number)=>view.getUint32(n,true)
  const decode=(start:number,len:number)=>new TextDecoder().decode(new Uint8Array(bytes,start,len))
  let end=bytes.byteLength-22
  while(end>=0&&end>=bytes.byteLength-65557&&u32(end)!==0x06054b50)end--
  if(end<0||u32(end)!==0x06054b50||u16(end+10)>5000)throw Error()
  const parts=new Map<string,number>()
  let pos=u32(end+16)
  for(let i=0;i<u16(end+10);i++){
    if(u32(pos)!==0x02014b50)throw Error()
    parts.set(decode(pos+46,u16(pos+28)),pos)
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32)
  }
  async function xml(name:string){
    const p=parts.get(name)
    if(p===undefined||u32(p+24)>12*1024*1024)throw Error()
    const local=u32(p+42),start=local+30+u16(local+26)+u16(local+28)
    const source=blob.slice(start,start+u32(p+20)).stream()
    const reader=(u16(p+10)===0?source:source.pipeThrough(new DecompressionStream('deflate-raw'))).getReader()
    const buffer=new Uint8Array(u32(p+24))
    let used=0
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      if(used+value.length>buffer.length){await reader.cancel();throw Error()}
      buffer.set(value,used);used+=value.length
    }
    const text=new TextDecoder().decode(buffer)
    if(used!==buffer.length||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error()
    const doc=new DOMParser().parseFromString(text,'application/xml')
    if(doc.querySelector('parsererror'))throw Error()
    return doc
  }
  return {parts,xml}
}
const nodes=(el:Document|Element,tag:string)=>Array.from(el.getElementsByTagNameNS('*',tag))
const textOf=(el:Element)=>nodes(el,'t').map(t=>t.textContent).join('')
const col=(i:number):string=>(i>=26?col(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26)
type Page={name:string;part?:string;load:()=>Promise<string[][]>}
async function pages(blob:Blob,slides:boolean):Promise<Page[]>{
  const {parts,xml}=await archive(blob)
  if(slides)return [...parts.keys()].filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).map((k,i)=>({
    name:'Trang '+(i+1),load:async()=>nodes(await xml(k),'p').slice(0,500).map(p=>[textOf(p)])
  }))
  const strings=parts.has('xl/sharedStrings.xml')?nodes(await xml('xl/sharedStrings.xml'),'si').map(textOf):[]
  const rels=new Map(nodes(await xml('xl/_rels/workbook.xml.rels'),'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]))
  return nodes(await xml('xl/workbook.xml'),'sheet').filter(s=>!['hidden','veryHidden'].includes(s.getAttribute('state')||'')).map(sheet=>{
    const target=rels.get(sheet.getAttribute('r:id'))||''
    return {name:sheet.getAttribute('name')||'Sheet',part:target.startsWith('/')?target.slice(1):'xl/'+target,load:async()=>{
      const data=await xml(target.startsWith('/')?target.slice(1):'xl/'+target)
      let width=0
      const rows=nodes(data,'row').slice(0,500).map((row,i)=>{
        const values=[row.getAttribute('r')||String(i+1)]
        for(const cell of nodes(row,'c')){
          const key=cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
          const n=key?[...key].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0):values.length
          if(n>52)continue
          width=Math.max(n,width)
          const v=nodes(cell,'v')[0]?.textContent??'', t=cell.getAttribute('t')
          values[n]=(t==='s'?strings[Number(v)]||'':t==='inlineStr'?textOf(cell):t==='b'?(v==='1'?'TRUE':'FALSE'):v||nodes(cell,'f')[0]?.textContent||'').slice(0,2000)
        }
        return values
      })
      return [['',...Array.from({length:width},(_,i)=>col(i))],...rows.map(r=>Array.from({length:width+1},(_,i)=>r[i]||''))]
    }}
  })
}
export function OfficeView({blob,slides,name,taskPath}:{blob:Blob;slides:boolean;name:string;taskPath:string}){
  const [changes,setChanges]=useState<Record<string,Record<string,string>>>({}),[cell,setCell]=useState(''),[value,setValue]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)

  const [list,setList]=useState<Page[]>([]),[index,setIndex]=useState(0),[rows,setRows]=useState<string[][]>(),[failed,fail]=useState(false)
  const part=list[index]?.part||''
  const dirty=Object.keys(changes).length>0
  useEffect(()=>{
    if(!dirty)return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  async function output(upload:boolean){
    setBusy(true);setMessage('')
    try{
      const archiveData=await archive(blob)
      const zip=unzipSync(new Uint8Array(await blob.arrayBuffer()))
      for(const [file,edits] of Object.entries(changes)){
        const doc=await archiveData.xml(file)
        const ns=doc.documentElement.namespaceURI
        const make=(tag:string)=>doc.createElementNS(ns,tag)
        const byRow=new Map(nodes(doc,'row').map(r=>[r.getAttribute('r'),r]))
        for(const [address,input] of Object.entries(edits)){
          const row=byRow.get(address.replace(/^\D+/,''))
          if(!row)throw Error('Không tìm thấy hàng '+address)
          const cells=nodes(row,'c')
          let c=cells.find(el=>el.getAttribute('r')===address)
          if(!c){
            c=make('c');c.setAttribute('r',address)
            const number=(a:string)=>[...a.replace(/\d/g,'')].reduce((v,x)=>v*26+x.charCodeAt(0)-64,0)
            row.insertBefore(c,cells.find(el=>number(el.getAttribute('r')||'')>number(address))||null)
          }
          if(nodes(c,'f').length)throw Error('Ô '+address+' chứa công thức. Hãy bỏ thay đổi ô này.')
          const numeric=/^-?(0|[1-9]\d*)(\.\d+)?$/.test(input)&&input.length<16&&(!c.hasAttribute('t')||c.getAttribute('t')==='n')
          c.replaceChildren()
          c.setAttribute('t',numeric?'n':'inlineStr')
          const text=make(numeric?'v':'t')
          text.textContent=input
          if(numeric)c.append(text)
          else{const inline=make('is');text.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');inline.append(text);c.append(inline)}
        }
        zip[file]=strToU8(new XMLSerializer().serializeToString(doc))
      }
      const result=new File([new Uint8Array(zipSync(zip,{level:4}))],name.replace(/\.xlsx$/i,'').slice(0,145)+' - bản sửa.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
      if(upload){
        await uploadFile(taskPath,result)
        void cache.invalidateQueries({predicate:q=>q.queryKey[0]===taskPath||String(q.queryKey[0]).includes('/files?')})
        setMessage('Đã lưu bản sao vào công việc.')
      }else{
        const a=document.createElement('a');a.href=URL.createObjectURL(result);a.download=result.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
        setMessage('Đã xuất bản sao.')
      }
    }catch(e){setMessage(e instanceof Error?e.message:errorText(e))}finally{setBusy(false)}
  }
  useEffect(()=>{
    let live=true
    pages(blob,slides).then(items=>{if(live){setList(items);fail(!items.length)}}).catch(()=>{if(live)fail(true)})
    return()=>{live=false}
  },[blob,slides])
  useEffect(()=>{
    let live=true
    if(list[index]){
      fail(false);setRows(undefined)
      list[index].load().then(data=>{if(live)setRows(data)}).catch(()=>{if(live)fail(true)})
    }
    return()=>{live=false}
  },[list,index])
  return <div className="tf-office">
    <div>{list.map((item,i)=><button type="button" key={i} aria-pressed={i===index} onClick={()=>{setIndex(i);setCell('')}}>{item.name}</button>)}</div>
    {!slides&&<div className="tf-cell-tools">
      <strong>{cell||'Chọn ô'}</strong>
      <input aria-label="Giá trị ô" placeholder="Chọn ô để sửa giá trị" maxLength={2000} disabled={!cell||busy} value={value} onChange={e=>{
        const v=e.target.value;setValue(v);setMessage('')
        setChanges({...changes,[part]:{...changes[part],[cell]:v}})
      }}/>
      <button disabled={!cell||busy} onClick={()=>{
        const next={...changes,[part]:{...changes[part]}};delete next[part][cell]
        if(!Object.keys(next[part]).length)delete next[part]
        setChanges(next);setCell('');setValue('');setMessage('')
      }}>Hoàn tác ô</button>
      <button disabled={!dirty||busy} onClick={()=>void output(false)}>Tải bản sửa</button>
      <button disabled={!dirty||busy} onClick={()=>void output(true)}>Lưu bản sao vào task</button>
    </div>}
    {message&&<p role="status">{message}</p>}
    <section>{failed?'Không thể đọc trang này. Hãy tải tệp gốc để xem.':!rows?'Đang đọc…':slides?rows.map(([line],i)=><p key={i}>{line}</p>):<table><tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=>i&&j?(()=>{const key=col(j-1)+row[0],value=changes[part]?.[key]??v
      return <td key={j} data-active={cell===key} tabIndex={0} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.click()}} onClick={()=>{setCell(key);setValue(value)}}>{value}</td>})():<th key={j}>{v}</th>)}</tr>)}</tbody></table>}</section>
    <small>{slides?'Nội dung chữ theo số trang trong tệp.':'Giá trị gốc · tối đa 500 hàng, 52 cột và 2.000 ký tự mỗi ô. Công thức không được tính lại.'}</small>
  </div>
}

// Build fresh elements from Word XML. Never copy source HTML, links or executable content.
export async function readWord(blob:Blob){
  const {xml,parts}=await archive(blob)
  const doc=await xml('word/document.xml')
  const root=document.createElement('div')
  const body=nodes(doc,'body')[0]
  if(!body)throw Error()
  const lines:string[]=[]
  function render(source:Element,target:HTMLElement,depth:number){
    if(depth>18)return
    for(const child of Array.from(source.children)){
      const key=child.localName
      if(key==='p'){
        const p=document.createElement('p')
        const align=nodes(child,'jc')[0]?.getAttribute('w:val')||''
        if(['left','right','center','both'].includes(align))p.style.textAlign=align==='both'?'justify':align
        for(const r of nodes(child,'r')){
          const span=document.createElement('span')
          if(nodes(r,'b').length)span.style.fontWeight='700'
          if(nodes(r,'i').length)span.style.fontStyle='italic'
          if(nodes(r,'u').length)span.style.textDecoration='underline'
          const size=Number(nodes(r,'sz')[0]?.getAttribute('w:val'))/2
          if(size>=8&&size<=48)span.style.fontSize=size+'pt'
          span.textContent=Array.from(r.children).map(n=>n.localName==='t'?n.textContent:n.localName==='tab'?'\t':n.localName==='br'?'\n':n.localName==='drawing'?'[Hình ảnh]':'').join('')
          p.append(span)
        }
        lines.push(p.textContent||'');target.append(p)
      }else if(['tbl','tr','tc'].includes(key)){
        const el=document.createElement(key==='tbl'?'table':key==='tr'?'tr':'td')
        render(child,el,depth+1);target.append(el)
      }else if(['sdt','sdtContent','ins','customXml'].includes(key))render(child,target,depth+1)
    }
  }
  render(body,root,0)
  if(!root.textContent?.trim()&&!nodes(doc,'drawing').length)throw Error()
  return {simple:!parts.has('[Content_Types].xml'),word:root.innerHTML,text:lines.join('\n')}
}
