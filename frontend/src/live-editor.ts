import * as Y from 'yjs'
import {Awareness} from 'y-protocols/awareness'
import {ySyncPlugin,yUndoPlugin,yCursorPlugin,undoCommand,redoCommand,prosemirrorToYXmlFragment} from 'y-prosemirror'
import {Schema,DOMParser,DOMSerializer,type MarkSpec,type NodeSpec} from 'prosemirror-model'
import {schema as basic} from 'prosemirror-schema-basic'
import {EditorState,TextSelection} from 'prosemirror-state'
import {EditorView} from 'prosemirror-view'
import {keymap} from 'prosemirror-keymap'
import {baseKeymap,setBlockType,toggleMark,wrapIn} from 'prosemirror-commands'
import {addListNodes,wrapInList,splitListItem} from 'prosemirror-schema-list'
import {tableNodes,tableEditing} from 'prosemirror-tables'
import 'prosemirror-view/style/prosemirror.css'
import 'prosemirror-tables/style/tables.css'

const block=(heading:boolean):NodeSpec=>({
  group:'block',content:'inline*',attrs:{level:{default:0},align:{default:''},leading:{default:''}},
  parseDOM:(heading?['h1','h2','h3']:['p','div']).map(tag=>({tag,getAttrs:el=>({
    level:Number(tag[1])||0,align:el.style.textAlign,leading:el.style.lineHeight
  })})),
  toDOM:n=>[heading?['h1','h2','h3'][Number(n.attrs.level)-1]||'h2':'p',{
    style:'text-align:'+(['left','right','center','justify'].includes(n.attrs.align)?n.attrs.align:'inherit')+';line-height:'+(['1','1.15','1.5','2'].includes(n.attrs.leading)?n.attrs.leading:'inherit')
  },0]
})
const nodes=addListNodes(basic.spec.nodes.remove('image').update('paragraph',block(false)).update('heading',block(true)),'paragraph block*','block')
  .append(tableNodes({tableGroup:'block',cellContent:'block+',cellAttributes:{}}))
const marks:Record<string,MarkSpec>={}
for(const [key,tag] of Object.entries({bold:'strong',italic:'em',underline:'u',strikeThrough:'s',superscript:'sup',subscript:'sub'})){
  const alt:Record<string,string>={bold:'b',italic:'i',strikeThrough:'strike'}
  marks[key]={parseDOM:[{tag},...(alt[key]?[{tag:alt[key]}]:[])],toDOM:()=>[tag,0]}
}
for(const [name,css] of Object.entries({fontSize:'font-size',fontName:'font-family',foreColor:'color',backColor:'background-color'})){
  marks[name]={attrs:{value:{}},parseDOM:[{style:css,getAttrs:value=>({value})}],
    toDOM:mark=>['span',{style:css+':'+(/^[\w #"'.(),-]{1,48}$/.test(mark.attrs.value)?String(mark.attrs.value):'inherit')},0]}
}
const schema=new Schema({nodes,marks})
const parse=(html:string)=>{
  const root=document.createElement('div')
  root.innerHTML=html
  return DOMParser.fromSchema(schema).parse(root)
}
function encode(bytes:Uint8Array){
  let s=''
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(s)
}
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export type Peer={id:number;name:string;typing:boolean;caret?:string}
export function liveEditor(host:HTMLElement,html:string,state:string|undefined,readonly:boolean,changed:()=>void){
  const doc=new Y.Doc()
  const fragment=doc.getXmlFragment('body')
  if(state)Y.applyUpdate(doc,decode(state))
  else{
    // Every first opener seeds identical item IDs, then edits with its own random ID.
    const seed=new Y.Doc()
    seed.clientID=1
    prosemirrorToYXmlFragment(parse(html),seed.getXmlFragment('body'))
    Y.applyUpdate(doc,Y.encodeStateAsUpdate(seed))
    seed.destroy()
  }
  const awareness=new Awareness(doc)
  const view=new EditorView(host,{
    editable:()=>!readonly,
    attributes:{role:'textbox','aria-label':'Nội dung tài liệu','aria-multiline':'true','aria-readonly':String(readonly)},
    state:EditorState.create({schema,plugins:[
      ySyncPlugin(fragment),yCursorPlugin(awareness),yUndoPlugin(),
      keymap({'Mod-z':undoCommand,'Mod-y':redoCommand,'Mod-Shift-z':redoCommand,'Mod-b':toggleMark(schema.marks.bold),'Mod-i':toggleMark(schema.marks.italic),'Mod-u':toggleMark(schema.marks.underline),Enter:splitListItem(schema.nodes.list_item)}),
      keymap(baseKeymap),tableEditing()
    ]})
  })
  doc.on('update',(_bytes:Uint8Array,origin:unknown)=>{if(origin!=='server'&&!readonly)changed()})
  function command(name:string,value=''){
    if(readonly)return
    view.focus()
    const {state,dispatch}=view,{from,to}=state.selection
    if(name==='undo'||name==='redo')return (name==='undo'?undoCommand:redoCommand)(state,dispatch)
    if(name==='insertText')return dispatch(state.tr.insertText(value))
    if(name==='insertHTML')return dispatch(state.tr.replaceSelectionWith(parse(value).firstChild!))
    if(name==='insertOrderedList'||name==='insertUnorderedList')return wrapInList(schema.nodes[name==='insertOrderedList'?'ordered_list':'bullet_list'])(state,dispatch)
    if(name==='formatBlock'){
      if(value==='blockquote')return wrapIn(schema.nodes.blockquote)(state,dispatch)
      return setBlockType(schema.nodes[value==='p'?'paragraph':'heading'],{level:Number(value[1])||0})(state,dispatch)
    }
    if(name==='removeFormat')return dispatch(state.tr.removeMark(from,to))
    if(name==='lineHeight'||name.startsWith('justify')){
      const tr=state.tr
      state.doc.nodesBetween(from,to,(node,pos)=>{
        if(node.isTextblock)tr.setNodeMarkup(pos,undefined,{...node.attrs,...(name==='lineHeight'?{leading:value}:{align:name==='justifyFull'?'justify':name.slice(7).toLowerCase()})})
      })
      return dispatch(tr)
    }
    const mark=schema.marks[name]
    if(!mark)return
    if(!value)return toggleMark(mark)(state,dispatch)
    if(name==='fontSize')value=[0,10,11,12,14,16,18,24][Number(value)]+'pt'
    const m=mark.create({value})
    dispatch(from===to?state.tr.addStoredMark(m):state.tr.addMark(from,to,m))
  }
  let previous=''
  return {command,
    content(){
      const root=document.createElement('div')
      root.append(DOMSerializer.fromSchema(schema).serializeFragment(view.state.doc.content))
      return root
    },
    find(needle:string,replacement?:string){
      const {from,to}=view.state.selection
      if(replacement!==undefined&&view.state.doc.textBetween(from,to)===needle){command('insertText',replacement);return 'Đã thay thế'}
      const hits:number[]=[]
      view.state.doc.descendants((node,pos)=>{
        if(node.text)for(let i=node.text.indexOf(needle);i>=0;i=node.text.indexOf(needle,i+needle.length))hits.push(pos+i)
      })
      if(!hits.length)return 'Không tìm thấy'
      const index=(hits.indexOf(from)+1)%hits.length,start=hits[index]
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,start,start+needle.length)).scrollIntoView())
      view.focus();return (index+1)+' / '+hits.length
    },
    snapshot:()=>encode(Y.encodeStateAsUpdate(doc)),
    merge:(s:string)=>Y.applyUpdate(doc,decode(s),'server'),
    caret(){
      const cursor=awareness.getLocalState()?.cursor
      return cursor?encode(new TextEncoder().encode(JSON.stringify(cursor))):null
    },
    peers(list:Peer[]){
      const signature=JSON.stringify(list)
      if(previous===signature)return
      previous=signature
      const states=awareness.getStates()
      for(const id of states.keys())if(id!==doc.clientID)states.delete(id)
      for(const p of list)if(p.caret)try{
        const cursor=JSON.parse(new TextDecoder().decode(decode(p.caret)))
        if(!cursor?.head||!cursor?.anchor)continue
        for(const relative of [cursor.head,cursor.anchor])Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(relative),doc)
        states.set(-p.id,{cursor,user:{name:p.name,color:['#007c69','#8946ba','#c05023','#2269bc'][p.id%4]}})
      }catch{/* Ignore invalid or stale coordinates. */}
      awareness.emit('change',[{added:[],updated:[],removed:[]},'server'])
    },
    destroy(){view.destroy();awareness.destroy();doc.destroy()}
  }
}
