import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
const stamp='2027-01-01T10:00:00Z',today='2027-01-01'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const task={id:31,title:'Thiết kế website',projectId:21,description:'Thiết kế giao diện',status:'TODO',priority:'HIGH',creatorId:1,assigneeId:1,startDate:null,dueDate:null,position:0,version:1,createdAt:stamp,updatedAt:stamp,canEdit:true,canAssign:true,canDelete:true}
const second={...task,id:32,title:'Kiểm thử API',position:1}
const people=[{id:1,name:me.fullName},{id:2,name:'Lan Anh'},{id:3,name:'Minh Khôi'}]
const timed=[{projectId:21,memberId:1,date:today,seconds:3600},{projectId:21,memberId:2,date:today,seconds:5400},{projectId:21,memberId:3,date:today,seconds:7200}]
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,{readonly=false,routePath='/w/7/p/21'}={}){
  let estimate={minutes:0,version:0},entries=[],active=null,next=10
  await page.clock.setFixedTime(new Date(stamp))
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1',''),method=req.method()
    const json=value=>route.fulfill({json:value}),empty=()=>route.fulfill({status:204})
    if(path==='/projects/21/planning')return json({tasks:[task,second].map(t=>({...t,milestoneId:null})),dependencies:[],milestones:[],canManage:!readonly,today})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([{...space,myRole:readonly?'MEMBER':'OWNER'}])
    if(path==='/workspaces/7/projects')return json([project])
    if(path==='/invitations')return json([])
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(path==='/projects/21/members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp}])
    if(path==='/projects/21/board')return json({projectId:21,readOnly:false,revision:'1',columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:status==='TODO'?[{...task,canEdit:!readonly},second]:[]}))})
    if(path==='/projects/21/tasks')return json({items:[task,second],page:0,size:20,totalElements:2,totalPages:1})
    if(path==='/projects/21/organization')return json({labels:[],tasks:{},canManage:!readonly})
    if(path==='/tasks/31'||path==='/tasks/32')return json({...path.endsWith('31')?task:second,canEdit:!readonly})
    if(/\/tasks\/3[12]\/organization$/.test(path))return json({labels:[],labelIds:[],subtasks:[],canEdit:!readonly})
    if(/\/tasks\/3[12]\/comments$/.test(path))return json([])
    if(/\/tasks\/3[12]\/attachments$/.test(path))return json({items:[],usedBytes:0,maxBytes:50000000,maxFiles:20,canWrite:!readonly})
    if(/\/tasks\/3[12]\/activity$/.test(path))return json({items:[],nextBeforeId:null})
    if(path==='/time/active')return json({active,serverNow:stamp})
    if(/\/tasks\/3[12]\/time$/.test(path))return json({estimate,totalSeconds:entries.reduce((n,e)=>n+(Date.parse(e.endedAt)-Date.parse(e.startedAt))/1000,0),entryCount:entries.length,entries,canEdit:!readonly})
    if(path==='/tasks/31/time-estimate'){expect(req.postDataJSON().version).toBe(estimate.version);estimate={minutes:req.postDataJSON().minutes,version:estimate.version+1};return json(estimate)}
    if(path==='/tasks/31/timer/start'){active={id:next++,taskId:31,projectId:21,workspaceId:7,taskTitle:task.title,startedAt:new Date(Date.parse(stamp)-65000).toISOString()};return empty()}
    if(path.startsWith('/time/stop/')){entries.push({...active,endedAt:stamp,source:'TIMER',note:'',version:1,userName:me.fullName,userId:me.id});active=null;return empty()}
    if(path==='/tasks/31/time-entries'&&method==='POST'){const e={id:next++,taskId:31,projectId:21,userId:1,userName:me.fullName,source:'MANUAL',version:0,...req.postDataJSON()};entries.push(e);return json(e)}
    if(path.startsWith('/tasks/31/time-entries/')){const id=Number(path.split('/').at(-1)),e=entries.find(e=>e.id===id);if(method==='PUT'){expect(req.postDataJSON().version).toBe(e.version);Object.assign(e,req.postDataJSON(),{version:e.version+1});return json(e)}expect(url.searchParams.get('version')).toBe(String(e.version));entries=entries.filter(e=>e.id!==id);return empty()}
    if(path==='/workspaces/7/time-summary')return json({today,from:url.searchParams.get('from'),to:url.searchParams.get('to'),projects:[{id:21,name:project.name}],members:people,days:timed,estimates:[{projectId:21,memberId:1,minutes:120}]})
    if(path==='/workspaces/7/timesheet'){const filter=url.searchParams.get('memberIds')?.split(',').map(Number);return json({page:0,hasMore:false,items:people.filter(p=>!filter||filter.includes(p.id)).map(p=>({entry:{id:100+p.id,taskId:31,projectId:21,userId:p.id,userName:p.name,startedAt:'2027-01-01T06:00:00Z',endedAt:stamp,source:'MANUAL',note:'',version:0},projectName:project.name,taskTitle:task.title,seconds:timed.find(t=>t.memberId===p.id).seconds}))})}
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto(routePath)
}
test('persistent global timer, estimate versions and manual time CRUD',async({page})=>{
  await fixture(page)
  await button(page,'Mở Thiết kế website').click()
  const panel=page.getByRole('region',{name:'Theo dõi thời gian'})
  await button(panel,'Sửa ước tính').click()
  await panel.getByLabel('Ước tính (phút)').fill('120')
  await button(panel,'Lưu').click()
  await expect(panel.locator('.time-task-metrics')).toContainText('2h 0p')
  await button(panel,'Bắt đầu timer').click()
  await expect(button(panel,'Dừng timer')).toBeVisible()
  await page.reload()
  await expect(button(panel,'Dừng timer')).toBeVisible()
  // A native modal makes the background inaccessible to role locators. Verify
  // the header DOM here; the actual stop button is exercised after closing it.
  await expect(page.locator('.time-header')).toBeVisible()
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy()
  await page.setViewportSize({width:1440,height:900})
  await button(page.getByRole('dialog'),'Đóng').first().click()
  await button(page,'Mở Kiểm thử API').click()
  await expect(button(panel,'Bắt đầu timer')).toBeDisabled()
  await expect(panel.getByText('Bạn đang có timer khác.',{exact:false})).toBeVisible()
  await button(page.getByRole('dialog'),'Đóng').first().click()
  await button(page,'Dừng timer toàn cục').click()
  await expect(button(page,'Dừng timer toàn cục')).toHaveCount(0)
  await button(page,'Mở Thiết kế website').click()
  await button(panel,'Ghi thủ công').click()
  await panel.getByLabel('Bắt đầu (VN)').fill('2027-01-01T13:00')
  await panel.getByLabel('Kết thúc (VN)').fill('2027-01-01T14:30')
  await panel.getByLabel('Ghi chú riêng tư').fill('Thiết kế component')
  const request=page.waitForRequest(r=>r.url().endsWith('/time-entries')&&r.method()==='POST')
  await button(panel,'Lưu phiên').click()
  expect((await request).postDataJSON().startedAt).toBe('2027-01-01T06:00:00.000Z')
  await expect(panel.getByText('Thiết kế component',{exact:true})).toBeVisible()
  const row=panel.locator('article').filter({hasText:'Thiết kế component'})
  await button(row,'Sửa phiên').click()
  await panel.getByLabel('Ghi chú riêng tư').fill('Đã hoàn thiện')
  await button(panel,'Lưu phiên').click()
  await expect(row).toHaveCount(0)
  const edited=panel.locator('article').filter({hasText:'Đã hoàn thiện'})
  await button(edited,'Xóa phiên').click()
  await button(edited,'Xóa').click()
  await expect(edited).toHaveCount(0)
})
test('filters instantly animate charts; export all selected daily rows; mobile layout',async({page})=>{
  await fixture(page,{routePath:'/w/7/timesheet'})
  await expect(page.getByRole('heading',{name:'Timesheet',exact:true})).toBeVisible()
  await expect(page.locator('.time-kpis section').first()).toContainText('4,5 giờ')
  await button(page,'Tất cả').click()
  await button(page,'Bỏ chọn hết').click()
  await page.getByRole('checkbox',{name:'Thế Tú'}).check()
  await page.getByRole('checkbox',{name:'Lan Anh'}).check()
  await expect(page.locator('.time-kpis section').first()).toContainText('2,5 giờ')
  await expect(page.locator('.time-sheet tbody tr')).toHaveCount(2)
  await page.getByRole('checkbox',{name:'Minh Khôi'}).check()
  await expect(page.locator('.time-kpis section').first()).toContainText('4,5 giờ')
  await expect(page.locator('.time-rank').filter({hasText:'Minh Khôi'})).toHaveAttribute('style','transform: translateY(0px);')
  const download=page.waitForEvent('download');await button(page,'Xuất CSV theo ngày').click()
  const csv=await readFile(await(await download).path(),'utf8');expect(csv).toContain('Minh Khôi');expect(csv).toContain('7200')
  if(process.env.TIME_SCREENSHOT)await page.screenshot({path:process.env.TIME_SCREENSHOT,fullPage:true})
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy()
})
test('read-only task never exposes mutation controls',async({page})=>{
  await fixture(page,{readonly:true})
  await button(page,'Mở Thiết kế website').click()
  const panel=page.getByRole('region',{name:'Theo dõi thời gian'})
  await expect(panel.getByText('Chưa ghi nhận thời gian.')).toBeVisible()
  await expect(button(panel,'Ghi thủ công')).toHaveCount(0)
  await expect(button(panel,'Bắt đầu timer')).toHaveCount(0)
  await expect(button(panel,'Sửa ước tính')).toHaveCount(0)
})
