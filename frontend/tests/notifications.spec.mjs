import { test, expect } from '@playwright/test'
const stamp='2026-12-31T10:00:00Z'
const me={id:2,fullName:'Người nhận',email:'member@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'MEMBER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const task={id:31,projectId:21,title:'Cập nhật trực tiếp',description:null,status:'TODO',priority:'HIGH',creatorId:1,assigneeId:2,startDate:null,dueDate:null,position:0,version:0,createdAt:stamp,updatedAt:stamp,canEdit:true,canAssign:false,canDelete:false}
const notice={id:101,kind:'TASK_ASSIGNED',actorId:1,actorName:'Chủ dự án',workspaceId:7,workspaceName:'Studio',projectId:21,projectName:'Website',taskId:31,taskTitle:task.title,detail:null,createdAt:stamp,readAt:null}
const now=()=>new Date().toISOString()
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page) {
  let items=[], tasks=[], dataRev=0, inboxRev=0, watchCalls=0, boardCalls=0
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(), url=new URL(req.url()), path=url.pathname.replace('/api/v1',''), method=req.method()
    const json=value=>route.fulfill({json:value})
    if(/^\/projects\/\d+\/organization$/.test(path))return json({labels:[],tasks:{},canManage:false})
    if(/^\/tasks\/\d+\/organization$/.test(path))return json({labels:[],labelIds:[],subtasks:[],canEdit:false})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([space])
    if(path==='/invitations')return json([])
    if(path==='/workspaces/7/projects')return json([project])
    if(path==='/collaboration/watch'){
      watchCalls++
      await new Promise(r=>setTimeout(r,250))
      return json({dataRevision:dataRev.toString(16).padStart(32,'0'),inboxRevision:inboxRev.toString(16).padStart(32,'0')})
    }
    if(path==='/notifications'){
      return json({items:items.filter(n=>!url.searchParams.has('unread')||!n.readAt),unreadCount:items.filter(n=>!n.readAt).length,nextBeforeId:null})
    }
    if(path==='/notifications/read-all'&&method==='PUT'){
      items=items.map(n=>({...n,readAt:n.readAt||now()}));inboxRev++;return route.fulfill({status:204})
    }
    if(/^\/notifications\/\d+\/read$/.test(path)&&method==='PUT'){
      const id=Number(path.split('/')[2]);items=items.map(n=>n.id===id?{...n,readAt:now()}:n);inboxRev++;return route.fulfill({status:204})
    }
    if(path==='/projects/21/members')return json([{userId:1,fullName:'Chủ dự án',role:'OWNER',joinedAt:stamp},{userId:2,fullName:me.fullName,role:'MEMBER',joinedAt:stamp}])
    if(path==='/projects/21/board'){boardCalls++;return json({projectId:21,readOnly:false,revision:String(dataRev),columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:tasks.filter(t=>t.status===status)}))})}
    if(path==='/projects/21/tasks')return json({items:tasks,page:0,size:100,totalElements:tasks.length,totalPages:1})
    if(path==='/tasks/31')return json(task)
    if(path==='/tasks/31/comments')return json([])
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/p/21')
  return {deliver(){items=[...items,notice];tasks=[task];dataRev++;inboxRev++}, second(){items=[{...notice,id:102,kind:'TASK_COMMENTED'},...items];inboxRev++},boardCalls:()=>boardCalls,watchCalls:()=>watchCalls}
}
test('remote board and badge update; mark individual notification and open its task',async({page})=>{
  const server=await fixture(page)
  await expect(page.locator('.top .sync-indicator')).toHaveAttribute('data-live','true')
  await expect(page.locator('.kanban')).toBeVisible()
  const before=server.boardCalls()
  server.deliver()
  await expect(button(page,'Mở Cập nhật trực tiếp')).toBeVisible()
  await expect(page.locator('.notification-number')).toHaveText('1')
  expect(server.boardCalls()).toBeGreaterThan(before)
  await button(page,'Thông báo').click()
  const dialog=page.getByRole('dialog',{name:'Thông báo'})
  await expect(dialog.getByText('Bạn được giao công việc')).toBeVisible()
  await dialog.getByRole('button',{name:/Đánh dấu đã đọc:/}).click()
  await expect(page.locator('.notification-number')).toHaveCount(0)
  await dialog.locator('.notice-open').click()
  await expect(page).toHaveURL(/task=31$/)
  await expect(page.getByRole('dialog',{name:'Công việc #31'})).toBeVisible()
})
test('mobile center, unread filter and mark all',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  const server=await fixture(page)
  await expect(page.locator('.top .sync-indicator')).toHaveAttribute('data-live','true')
  server.deliver();server.second()
  await expect(page.locator('.notification-number')).toHaveText('2')
  await button(page,'Thông báo').click()
  const dialog=page.getByRole('dialog',{name:'Thông báo'})
  await dialog.getByRole('link',{name:'Mở trung tâm thông báo'}).click()
  await expect(page).toHaveURL(/\/notifications$/)
  await page.getByRole('button',{name:/^Chưa đọc/}).click()
  await expect(page.locator('.notice-row')).toHaveCount(2)
  await button(page,'Đọc tất cả').click()
  await expect(page.getByText('Bạn đã đọc hết thông báo')).toBeVisible()
  await expect(page.locator('.notification-number')).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
})
