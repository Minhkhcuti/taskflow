import { test,expect } from '@playwright/test'
const stamp='2026-12-31T10:00:00Z'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const task={id:31,title:'Thiết kế website',projectId:21,description:null,status:'IN_PROGRESS',priority:'HIGH',creatorId:1,assigneeId:1,startDate:null,dueDate:'2027-01-08',position:0,version:1,createdAt:stamp,updatedAt:stamp,canEdit:true,canAssign:true,canDelete:true}
const event=(id,extra={})=>({id,workspaceId:7,projectId:21,projectName:'Website',taskId:31,taskTitle:task.title,taskAvailable:true,actorId:1,actorName:'Thế Tú',category:'TASK',action:'UPDATED',field:'STATUS',oldValue:'TODO',newValue:'IN_PROGRESS',subjectName:null,createdAt:stamp,...extra})
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,{initial='/w/7/activity',member=false,customRows}={}){
  let rows=customRows||[
    event(8),event(7,{category:'FILE',action:'ADDED',field:null,oldValue:null,newValue:null,subjectName:'Design.pdf'}),
    event(6,{category:'COMMENT',action:'ADDED',field:null,oldValue:null,newValue:null,actorName:'Lan Anh',actorId:2}),
    event(5,{action:'UPDATED',field:'DUE_DATE',oldValue:null,newValue:'2027-01-08'}),
    event(4,{action:'DELETED',field:null,oldValue:null,newValue:null,taskId:32,taskTitle:'Task cũ',taskAvailable:false,subjectName:'Task cũ'}),
    event(3,{category:'MEMBER',action:'ADDED',field:null,oldValue:null,newValue:null,taskId:null,taskTitle:null,taskAvailable:false,subjectName:'Lan Anh'}),
    event(2,{category:'INVITATION',action:'INVITED',field:null,oldValue:null,newValue:null,projectId:null,projectName:null,taskId:null,taskTitle:null,taskAvailable:false,subjectName:'Lan Anh'}),
    event(1,{action:'CREATED',field:null,oldValue:null,newValue:null,createdAt:'2026-12-30T10:00:00Z'}),
  ]
  let revision='0'.repeat(32)
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1','')
    const json=value=>route.fulfill({json:value})
    if(/^\/projects\/\d+\/organization$/.test(path))return json({labels:[],tasks:{},canManage:false})
    if(/^\/tasks\/\d+\/organization$/.test(path))return json({labels:[],labelIds:[],subtasks:[],canEdit:false})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([{...space,myRole:member?'MEMBER':'OWNER'}])
    if(path==='/workspaces/7/projects')return json([project])
    if(path==='/invitations')return json([])
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/collaboration/watch')return json({dataRevision:revision,inboxRevision:'0'.repeat(32)})
    if(path==='/projects/21/members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp}])
    if(path==='/projects/21/board')return json({projectId:21,readOnly:false,revision:'test',columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:status==='IN_PROGRESS'?[task]:[]}))})
    if(path==='/tasks/31')return json(task)
    if(path==='/tasks/31/comments')return json([])
    if(path==='/tasks/31/attachments')return json({items:[],usedBytes:0,maxBytes:50*1024*1024,maxFiles:20,canWrite:true})
    if(path.endsWith('/activity')){
      expect(req.headers().authorization).toBe('Bearer mock')
      const category=url.searchParams.get('category'),q=url.searchParams.get('q')?.toLowerCase(),before=Number(url.searchParams.get('beforeId')||9999)
      let result=rows.filter(e=>e.id<before&&(!category||e.category===category)&&(!q||[e.actorName,e.taskTitle,e.subjectName,e.newValue].some(v=>v?.toLowerCase().includes(q))))
      if(path.startsWith('/projects')||member)result=result.filter(e=>e.projectId===21)
      if(path.startsWith('/tasks'))result=result.filter(e=>e.taskId===31)
      const items=result.slice(0,4)
      return json({items,nextBeforeId:result.length>4?items.at(-1).id:null})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto(initial)
  return {add(){rows=[event(9,{field:'PRIORITY',oldValue:'MEDIUM',newValue:'URGENT'}),...rows];revision='1'.repeat(32)}}
}
test('workspace activity, translated differences, filter, cursor and live refresh',async({page})=>{
  const fixtureState=await fixture(page)
  const feed=page.getByRole('region',{name:'Nhật ký hoạt động'})
  await expect(feed.getByText('Cần làm',{exact:true})).toBeVisible()
  await expect(feed.getByText('Đang làm',{exact:true})).toBeVisible()
  await expect(feed.getByText('08/01/2027',{exact:true})).toBeVisible()
  await button(feed,'Cũ hơn').click()
  await expect(feed.getByText('Task cũ · Đã xóa',{exact:true})).toBeVisible()
  await expect(feed.getByRole('link',{name:'Task cũ'})).toHaveCount(0)
  await button(feed,'Mới nhất').click()
  await feed.getByLabel('Loại hoạt động').selectOption('FILE')
  await expect(feed.getByText('Design.pdf',{exact:true})).toBeVisible()
  await expect(feed.getByText('Cần làm',{exact:true})).toHaveCount(0)
  await button(feed,'Xóa lọc').click()
  await feed.getByRole('searchbox').fill('Lan Anh')
  await expect(feed.getByText('Lan Anh',{exact:true}).first()).toBeVisible()
  await button(feed,'Xóa lọc').click()
  fixtureState.add()
  await expect(feed.getByText('Khẩn cấp',{exact:true})).toBeVisible()
})
test('project activity and task history, including mobile navigation',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await fixture(page,{initial:'/w/7/p/21?view=activity'})
  const feed=page.getByRole('region',{name:'Nhật ký hoạt động'})
  await expect(feed.getByText('Design.pdf',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  await feed.getByRole('button',{name:task.title,exact:true}).first().click()
  const dialog=page.getByRole('dialog',{name:'Công việc #31'})
  await expect(dialog).toBeVisible()
  await button(dialog,'Lịch sử hoạt động').click()
  const history=dialog.getByRole('region',{name:'Nhật ký hoạt động'})
  await expect(history.getByText('Đang làm',{exact:true})).toBeVisible()
  await history.getByLabel('Loại hoạt động').selectOption('COMMENT')
  await expect(history.getByText('Lan Anh',{exact:true})).toBeVisible()
})
test('ordinary member does not get workspace or invitation filters',async({page})=>{
  await fixture(page,{member:true})
  const feed=page.getByRole('region',{name:'Nhật ký hoạt động'})
  await expect(feed.getByText('Cần làm',{exact:true})).toBeVisible()
  await expect(feed.getByRole('option',{name:'Lời mời',exact:true})).toHaveCount(0)
  await expect(feed.getByRole('option',{name:'Không gian',exact:true})).toHaveCount(0)
})


test.describe('Vietnam activity timezone',()=>{
  test.use({timezoneId:'America/Los_Angeles'})
  test('UTC timestamps cross midnight consistently regardless of browser timezone',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-12-31T17:30:00Z'))
    await fixture(page,{customRows:[
      event(3,{createdAt:'2026-12-31T17:15:00Z'}),
      event(2,{createdAt:'2026-12-31T17:00:00Z'}),
      event(1,{createdAt:'2026-12-31T16:59:00Z'}),
    ]})
    const feed=page.getByRole('region',{name:'Nhật ký hoạt động'})
    const today=feed.locator('.activity-day').filter({has:page.getByText('2027-01-01',{exact:true})})
    const yesterday=feed.locator('.activity-day').filter({has:page.getByText('2026-12-31',{exact:true})})
    await expect(today.locator('h3')).toContainText('Hôm nay')
    await expect(today.locator('time')).toHaveText(['00:15','00:00'])
    await expect(yesterday.locator('time')).toHaveText('23:59')
    await expect(today.locator('time').first()).toHaveAttribute('datetime','2026-12-31T17:15:00Z')
    await expect(feed.getByText('Giờ Việt Nam (UTC+7) · Chỉ đọc')).toBeVisible()
    const request=page.waitForRequest(r=>r.url().includes('/activity?')&&new URL(r.url()).searchParams.get('from')==='2027-01-01')
    await feed.getByLabel('Từ ngày').fill('2027-01-01')
    await request
  })
})
