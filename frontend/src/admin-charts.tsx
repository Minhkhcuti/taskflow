import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, ChevronRight, RefreshCw } from 'lucide-react'
import { useData } from './api'
import { Loading, Problem } from './ui'
import type { AdminStats } from './admin'
import { AdminExportButton } from './admin-export'

const fmt = new Intl.NumberFormat('vi-VN')
const modes = {
  users: { name:'Tài khoản', active:'Hoạt động', other:'Đã khóa', href:'/admin/users' },
  spaces: { name:'Không gian', active:'Hoạt động', other:'Lưu trữ', href:'/admin/workspaces' },
  tasks: { name:'Công việc', active:'Hoàn thành', other:'Chưa hoàn thành', href:'/admin/projects' },
} as const
type Mode = keyof typeof modes
export function AdminDistribution({stats:d}:{stats:AdminStats}) {
  const [mode,setMode]=useState<Mode>('users'),[selected,setSelected]=useState<'active'|'other'|null>(null)
  const {name,active,other,href}=modes[mode]
  const total=mode==='users'?d.users:mode==='spaces'?d.workspaces:d.tasks
  const value=mode==='users'?d.enabledUsers:mode==='spaces'?d.activeWorkspaces:d.completedTasks
  const remainder=Math.max(0,total-value), ratio=total?100*value/total:0
  return <section className="glass panel adminPanel adminDistribution">
    <div className="adminPanelTitle"><h2>Phân bố hệ thống</h2><Link to={href}>Quản lý <ChevronRight size={15}/></Link></div>
    <div className="segments glass adminSegments" role="group" aria-label="Phân bố theo đối tượng">
      {(Object.keys(modes) as Mode[]).map(k=><button type="button" key={k} aria-pressed={mode===k} onClick={()=>{setMode(k);setSelected(null)}}>{modes[k].name}</button>)}
    </div>
    <div className="adminDonut" role="img" aria-label={name+': '+fmt.format(value)+' '+active+', '+fmt.format(remainder)+' '+other}>
      <svg viewBox="0 0 180 180" aria-hidden="true">
        <defs><linearGradient id="admin-ring-accent" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#78d8cc"/><stop offset="1" stopColor="#298a91"/></linearGradient></defs>
        <circle cx="90" cy="90" r="72" fill="none" stroke="var(--line)" strokeWidth="18"/>
        <g transform="rotate(-90 90 90)">
          <circle className="adminRingOther" cx="90" cy="90" r="72" pathLength="100" fill="none" strokeWidth={selected==='other'?22:18} stroke="var(--admin-other)" strokeDasharray={total?(100-ratio)+' '+ratio:'0 100'} strokeDashoffset={-ratio}/>
          <circle className="adminRingActive" cx="90" cy="90" r="72" pathLength="100" fill="none" strokeWidth={selected==='active'?22:18} stroke="url(#admin-ring-accent)" strokeDasharray={ratio+' '+(100-ratio)}/>
        </g>
      </svg>
      <div className="adminDonutCenter"><strong>{fmt.format(selected==='active'?value:selected==='other'?remainder:total)}</strong><small>{selected==='active'?active:selected==='other'?other:name}</small></div>
    </div>
    <div className="adminDonutLegend">
      {([['active',active,value],['other',other,remainder]] as const).map(([key,label,count])=><button type="button" key={key} aria-pressed={selected===key} onClick={()=>setSelected(v=>v===key?null:key)}><i data-key={key}/><span>{label}</span><b>{fmt.format(count)}</b><small>{total?Math.round(count/total*100):0}%</small></button>)}
    </div>
  </section>
}
type Day = {date:string;users:number;workspaces:number;projects:number;tasks:number}
const metrics = {users:'Tài khoản',workspaces:'Không gian',projects:'Dự án',tasks:'Công việc'} as const
type Metric=keyof typeof metrics
const dayLabel=(iso:string)=>iso.slice(8,10)+'/'+iso.slice(5,7)
type Bucket={start:string;end:string;values:Record<Metric,number>}
export function AdminTrend(){
  const [days,setDays]=useState(30),[metric,setMetric]=useState<Metric>('users'),[selected,setSelected]=useState<string|null>(null)
  const q=useData<Day[]>('/admin/analytics?days='+days)
  const buckets=useMemo(()=>{
    const output:Bucket[]=[]
    const rows=q.data||[],step=days===90?7:1
    for(let i=0;i<rows.length;i+=step){
      const group=rows.slice(i,i+step)
      const values={users:0,workspaces:0,projects:0,tasks:0}
      group.forEach(row=>{(Object.keys(values) as Metric[]).forEach(key=>values[key]+=row[key])})
      output.push({start:group[0].date,end:group[group.length-1].date,values})
    }
    return output
  },[q.data,days])
  const total=buckets.reduce((a,b)=>a+b.values[metric],0),max=Math.max(2,...buckets.map(b=>b.values[metric]))
  const active=buckets.find(b=>b.start===selected)
  const label=(b:Bucket)=>b.start===b.end?dayLabel(b.start):dayLabel(b.start)+'–'+dayLabel(b.end)
  return <section className="glass panel adminPanel adminTrend">
    <div className="adminPanelTitle"><div><h2><BarChart3 size={18}/> Hoạt động theo thời gian</h2><p className="adminChartSub">Số lượng tạo mới · giờ Việt Nam</p></div><div className="row adminChartActions"><AdminExportButton kind="analytics" days={days} disabled={!q.data||!!q.error||q.isFetching}/><div className="segments glass adminSegments" role="group" aria-label="Khoảng thời gian">{[7,30,90].map(n=><button type="button" key={n} aria-pressed={days===n} onClick={()=>{setDays(n);setSelected(null)}}>{n} ngày</button>)}</div><button type="button" className="icon glass" title="Cập nhật biểu đồ" aria-label="Cập nhật biểu đồ" disabled={q.isFetching} onClick={()=>void q.refetch()}><RefreshCw size={17}/></button></div></div>
    <div className="adminChartToolbar"><div className="segments glass adminSegments" role="group" aria-label="Chỉ số theo thời gian">{(Object.keys(metrics) as Metric[]).map(k=><button type="button" key={k} aria-pressed={metric===k} onClick={()=>setMetric(k)}>{metrics[k]}</button>)}</div><div className="adminChartTotal"><b>{q.data?fmt.format(total):'—'}</b><span>{metrics[metric]} mới</span></div></div>
    {q.error?<Problem error={q.error} retry={q.refetch}/>:!q.data?<Loading/>:<>
      <div className="adminChartReadout" aria-live="polite">{active?<><b>{label(active)}</b><span>{fmt.format(active.values[metric])} {metrics[metric].toLocaleLowerCase('vi')}</span></>:<span>Chọn cột để xem chi tiết {days===90?'từng tuần':'từng ngày'}</span>}</div>
      <div className="adminPlot">
        <div className="adminAxis" aria-hidden="true"><span>{fmt.format(max)}</span><span>{fmt.format(max/2)}</span><span>0</span></div>
        <div className="adminBars" aria-label="Biểu đồ số lượng tạo mới" style={{gridTemplateColumns:'repeat('+buckets.length+',minmax(0,1fr))'}}>
          {buckets.map((b,i)=><button type="button" key={b.start} className="adminBar" aria-label={label(b)+': '+fmt.format(b.values[metric])+' '+metrics[metric]} aria-pressed={selected===b.start} title={label(b)+': '+fmt.format(b.values[metric])} onPointerEnter={()=>setSelected(b.start)} onFocus={()=>setSelected(b.start)} onClick={()=>setSelected(b.start)}><span className="adminBarFill" style={{transform:'scaleY('+b.values[metric]/max+')'}}/><span className="adminBarLabel" aria-hidden="true">{i===0||i===buckets.length-1||i%Math.ceil(buckets.length/5)===0?dayLabel(b.start):''}</span></button>)}
        </div>
      </div>
      <p className="adminChartSub">{metric==='tasks'?'Chỉ tính công việc hiện chưa bị xóa. ':''}{days===90?'Mỗi cột đại diện tối đa 7 ngày. ':''}Hôm nay có thể chưa đủ dữ liệu cả ngày.</p>
    </>}
  </section>
}
