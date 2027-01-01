import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
const stamp='2027-01-01T02:00:00Z',today='2027-01-01'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const projects=[{...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true},{...space,id:22,name:'Mobile App',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}]
const people=[{id:1,name:'Thế Tú'},{id:2,name:'Lan Anh'},{id:3,name:'Minh Khôi'},{id:4,name:'=2+2'}]
const bucket=(projectId,memberId,extra)=>({projectId,memberId,backlog:0,todo:0,inProgress:0,inReview:0,done:0,low:0,medium:0,high:0,urgent:0,overdue:0,onTime:0,lateDone:0,unknownCompletion:0,subtaskTotal:0,subtaskDone:0,...extra})
const buckets=[bucket(21,1,{todo:3,inProgress:1,done:5,medium:5,high:4,overdue:2,onTime:4,lateDone:1,subtaskTotal:10,subtaskDone:6}),
  bucket(21,2,{todo:2,done:3,medium:5,onTime:2,unknownCompletion:1}),bucket(21,3,{todo:7,done:1,high:8,overdue:3,onTime:1}),
  bucket(22,2,{inProgress:2,done:2,low:4,onTime:1,unknownCompletion:1}),bucket(22,0,{backlog:1,medium:1}),bucket(22,4,{todo:1,medium:1})]
const days=Array.from({length:18},(_,i)=>({projectId:i%4===0?22:21,memberId:1+i%3,date:'2026-12-'+String(14+i).padStart(2,'0'),created:1+i%4,completed:i%3}))
async function fixture(page,{fail=false}={}){
  await page.clock.setFixedTime(new Date(stamp))
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.replace('/api/v1','')
    const json=value=>route.fulfill({json:value})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([space])
    if(path==='/workspaces/7/projects')return json(projects)
    if(path==='/invitations')return json([])
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(path==='/time/active')return json({active:null,serverNow:stamp})
    if(path==='/workspaces/7/time-summary')return json({today,from:url.searchParams.get('from'),to:url.searchParams.get('to'),projects:projects.map(p=>({id:p.id,name:p.name})),members:people,days:[],estimates:[]})
    if(path==='/workspaces/7/reports'){
      if(fail)return route.fulfill({status:403,json:{detail:'Forbidden'}})
      const from=url.searchParams.get('from')||'2026-12-03',to=url.searchParams.get('to')||today
      return json({today,from,to,generatedAt:stamp,projects:projects.map(p=>({id:p.id,name:p.name,status:p.status,active:true})),members:people,buckets,days:days.filter(d=>d.date>=from&&d.date<=to)})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/reports')
}
const button=(p,name)=>p.getByRole('button',{name,exact:true})
test('member selection animates stable rankings, project scope, date range, reduced data and CSV',async({page})=>{
  await fixture(page)
  await expect(page.getByRole('heading',{name:'Báo cáo & phân tích'})).toBeVisible()
  await button(page,'Tất cả người phụ trách').click()
  await button(page,'Bỏ chọn hết').click()
  await page.getByLabel('Thế Tú',{exact:true}).check()
  await page.getByLabel('Lan Anh',{exact:true}).check()
  const tu=page.locator('.report-rank-row[data-member="1"]')
  await expect(tu).toHaveAttribute('data-rank','2') // equal open counts, Lan sorts before Tú
  await expect(page.locator('.report-kpi').first().locator('.report-number')).toHaveText('18')
  await page.getByLabel('Minh Khôi',{exact:true}).check()
  await expect(tu).toHaveAttribute('data-rank','3')
  await expect(page.locator('.report-rank-row[data-member="3"]')).toHaveAttribute('data-rank','1')
  expect(await tu.evaluate(el=>getComputedStyle(el).transitionProperty)).toContain('transform')
  await expect(page.locator('.report-kpi').first().locator('.report-number')).toHaveText('26')
  await button(page,'Hoàn thành').click()
  await expect(tu).toHaveAttribute('data-rank','2') // Lan Anh done 5, tie by name
  await button(page,'Đóng bộ chọn thành viên').click()
  await page.getByLabel('Dự án báo cáo').selectOption('21')
  await expect(tu).toHaveAttribute('data-rank','1')
  await expect(page.locator('.report-kpi').first().locator('.report-number')).toHaveText('22')
  const request=page.waitForRequest(r=>r.url().includes('/reports?')&&new URL(r.url()).searchParams.get('from')==='2026-12-20')
  await page.getByLabel('Báo cáo từ ngày').fill('2026-12-20')
  await button(page,'Áp dụng').click()
  await request
  await expect(page.locator('.report-trend-panel .report-panel-head p')).toContainText('20-12')
  await page.getByLabel('Báo cáo từ ngày').fill('2026-01-01')
  await expect(button(page,'Áp dụng')).toBeDisabled()
  await page.getByLabel('Báo cáo từ ngày').fill('2026-12-20')
  await button(page,'Đặt lại').click()
  await button(page,'Tất cả người phụ trách').click()
  await button(page,'Bỏ chọn hết').click()
  await page.getByLabel('=2+2',{exact:true}).check()
  const download=page.waitForEvent('download')
  await button(page,'Xuất CSV').click()
  const file=await download
  expect(file.suggestedFilename()).toBe('taskflow-report-2027-01-01.csv')
  expect(await readFile(await file.path(),'utf8')).toContain('"\'=2+2"')
})
test('mobile and reduced motion, report chart details',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.emulateMedia({reducedMotion:'reduce'})
  await fixture(page)
  await expect(page.locator('.report-donut')).toBeVisible()
  expect(await page.locator('.report-rank-row').first().evaluate(el=>getComputedStyle(el).transitionDuration)).toBe('0s')
  await page.locator('.report-day').first().click()
  await expect(page.locator('.report-chart-caption')).toContainText('việc tạo')
  await page.getByText('Xem dữ liệu dạng bảng',{exact:true}).click()
  await expect(page.locator('.report-trend-panel table')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy()
})
test('report denial does not show data or allow CSV',async({page})=>{
  await fixture(page,{fail:true})
  await expect(page.locator('.report-kpis')).toHaveCount(0)
  await expect(button(page,'Xuất CSV')).toBeDisabled()
  await expect(page.getByText('Thử lại',{exact:true})).toBeVisible()
})
test('desktop design capture',async({page})=>{
  await fixture(page)
  await expect(page.locator('.report-donut')).toBeVisible()
  if(process.env.REPORT_SCREENSHOT)await page.screenshot({path:process.env.REPORT_SCREENSHOT,fullPage:true})
})
