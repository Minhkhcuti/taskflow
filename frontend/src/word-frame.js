// Executed exclusively in an opaque-origin iframe. Only the parent may supply a document.
const root=document.getElementById('pages')
let sheets=[],zoom=0,index=0,pending=false
function report(){
  pending=false
  index=Math.max(0,sheets.findLastIndex(p=>p.getBoundingClientRect().top<=innerHeight*.4))
  parent.postMessage({kind:'position',page:index+1,total:sheets.length,scale:Math.round(Number(root.style.zoom)*100)},'*')
}
function scale(value){
  const before=sheets[index],ratio=before?(scrollY-before.offsetTop*Number(root.style.zoom||1))/Math.max(1,before.getBoundingClientRect().height):0
  zoom=value
  const widest=sheets.reduce((a,p)=>Math.max(a,p.offsetWidth),1)
  root.style.zoom=String(value||Math.min(1.35,(document.documentElement.clientWidth-32)/widest))
  if(before)scrollTo(0,before.getBoundingClientRect().top+scrollY+ratio*before.getBoundingClientRect().height)
  report()
}
addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(report)}})
addEventListener('resize',()=>scale(zoom))
addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()},true)
async function borders(data){
  const file=(await JSZip.loadAsync(data)).file('word/document.xml')
  const xml=new DOMParser().parseFromString(await file.async('string'),'application/xml')
  const sections=Array.from(xml.getElementsByTagNameNS('*','sectPr'))
  const attr=(el,key)=>el?.getAttribute('w:'+key)
  let section=0
  for(const [i,page] of sheets.entries()){
    const props=sections[Math.min(section,sections.length-1)]
    const def=props?.getElementsByTagNameNS('*','pgBorders')[0]
    if(!def)continue
    const display=attr(def,'display')
    if((display==='firstPage'&&i)||(display==='notFirstPage'&&!i))continue
    const box=document.createElement('div')
    box.className='page-frame'
    for(const side of ['top','left','bottom','right']){
      const edge=def.getElementsByTagNameNS('*',side)[0]
      const kind=attr(edge,'val')
      const space=Math.min(96,Math.max(0,Number(attr(edge,'space')||0)))
      box.style[side]=attr(def,'offsetFrom')==='page'?space+'pt':'max(0px, calc('+getComputedStyle(page).getPropertyValue('padding-'+side)+' - '+space+'pt))'
      if(!kind||['nil','none'].includes(kind))continue
      const color=attr(edge,'color')
      box.style.setProperty('border-'+side,Math.min(12,Number(attr(edge,'sz')||8)/8)+'pt '+(['double','dotted','dashed'].includes(kind)?kind:'solid')+' '+(/^[a-f0-9]{6}$/i.test(color)?'#'+color:'#222'))
    }
    page.append(box)
  }
}
addEventListener('message',async e=>{
  if(e.source!==parent)return
  const msg=e.data
  if(msg.kind==='zoom')return scale(msg.value)
  if(msg.kind==='page')return sheets[msg.value-1]?.scrollIntoView({block:'start'})
  if(msg.kind!=='open')return
  try{
    await docx.renderAsync(msg.data,root,document.getElementById('styles'),{breakPages:true,ignoreLastRenderedPageBreak:false,renderAltChunks:false,renderHeaders:true,renderFooters:true,useBase64URL:true})
    sheets=Array.from(root.querySelectorAll('.docx-wrapper>section.docx'))
    if(!sheets.length||(!root.textContent.trim()&&!root.querySelector('img,svg,table')))throw Error()
    root.querySelectorAll('a').forEach(el=>el.removeAttribute('href'))
    await borders(msg.data).catch(()=>{})
    scale(0)
  }catch{parent.postMessage({kind:'failed'},'*')}
})
