// Calendar-only arithmetic. Parse ISO local dates as UTC days, never shift a task
// date through the browser's time zone or DST.
export type CalendarMode = 'day' | 'week' | 'month'
export type ScheduleView = 'calendar' | 'timeline' | 'gantt'
const pattern = /^\d{4}-\d{2}-\d{2}$/
const dayMs = 86_400_000
export const currentDay = () => new Date().toLocaleDateString('sv-SE')
const fromIso = (value: string) => new Date(value + 'T00:00:00Z')
const toIso = (value: Date) => value.toISOString().slice(0,10)
const minDay = fromIso('0001-01-01').getTime(), maxDay = fromIso('9999-12-31').getTime()
const clamp = (value:Date) => new Date(Math.max(minDay,Math.min(maxDay,value.getTime())))
export function validDay(value: string | null): value is string {
  if (!value || !pattern.test(value) || value < '0001-01-01') return false
  const d = fromIso(value)
  return Number.isFinite(d.getTime()) && toIso(d) === value
}
export function addDays(value: string, amount: number) {
  return toIso(clamp(new Date(fromIso(value).getTime()+amount*dayMs)))
}
export function dayDistance(from: string, to: string) {
  return Math.round((fromIso(to).getTime()-fromIso(from).getTime())/dayMs)
}
export function weekStart(value: string) {
  return addDays(value, -(fromIso(value).getUTCDay()+6)%7)
}
export const monthStart = (value:string) => value.slice(0,7)+'-01'
export function addMonths(value: string, amount: number) {
  const first=fromIso(monthStart(value))
  first.setUTCMonth(first.getUTCMonth()+amount)
  const next=new Date(first)
  next.setUTCMonth(next.getUTCMonth()+1,0)
  first.setUTCDate(Math.min(Number(value.slice(8,10)),next.getUTCDate()))
  return toIso(clamp(first))
}
export function monthEnd(value:string) { const d=fromIso(monthStart(value));d.setUTCMonth(d.getUTCMonth()+1,0);return toIso(clamp(d)) }
export const days = (start:string,end:string) => Array.from({length:Math.max(0,dayDistance(start,end)+1)},(_,i)=>addDays(start,i))
export function period(value:string,mode:CalendarMode) {
  if(mode==='day')return {start:value,end:value}
  if(mode==='week'){const start=weekStart(value);return {start,end:addDays(start,6)}}
  return {start:monthStart(value),end:monthEnd(value)}
}
export const fmt = (value:string, options: Intl.DateTimeFormatOptions) =>
  fromIso(value).toLocaleDateString('vi-VN',{...options,timeZone:'UTC'})
export const shortDay = (value:string) => fmt(value,{day:'2-digit',month:'2-digit'})
export function periodTitle(start:string,end:string,mode:CalendarMode) {
  if(mode==='month')return fmt(start,{month:'long',year:'numeric'})
  if(start===end)return fmt(start,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  return shortDay(start)+(start.slice(0,4)!==end.slice(0,4)?'/'+start.slice(0,4):'')+' – '+shortDay(end)+'/'+end.slice(0,4)
}
export function spanOf(task:{startDate:string|null;dueDate:string|null}) {
  const start=task.startDate||task.dueDate, end=task.dueDate||task.startDate
  if(!validDay(start)||!validDay(end)||end<start)return null
  return {start,end}
}
export function intersects(span:{start:string;end:string}|null,start:string,end:string) {
  return !!span && span.start<=end && span.end>=start
}
