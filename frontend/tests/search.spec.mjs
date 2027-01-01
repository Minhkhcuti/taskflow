import {test,expect} from '@playwright/test'
const stamp='2026-12-31T10:00:00Z'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const second={...space,id:9,name:'Đồ án'}
const project={...second,id:21,name:'Website',workspaceId:9,workspaceStatus:'ACTIVE',projectMember:true}
const task={id:31,title:'Thiết kế website',projectId:21,description:'Bàn giao mô hình',status:'TODO',priority:'HIGH',creatorId:1,assigneeId:1,startDate:null,dueDate:null,position:0,version:1,createdAt:stamp,updatedAt:stamp,canEdit:true,canAssign:true,canDelete:true}
const hit={type:'TASK',id:31,workspaceId:9,projectId:21,taskId:31,title:task.title,excerpt:task.description,workspaceName:second.name,projectName:project.name,status:task.status,priority:task.priority}
async function fixture(page){
  const calls=[]
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.replace('/api/v1','')
    const json=value=>route.fulfill({json:value})
    if(/^\/projects\/\d+\/organization$/.test(path))return json({labels:[],tasks:{},canManage:false})
    if(/^\/tasks\/\d+\/organization$/.test(path))return json({labels:[],labelIds:[],subtasks:[],canEdit:false})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([space,second])
    if(path==='/workspaces/7/projects')return json([])
    if(path==='/workspaces/9/projects')return json([project])
    if(path==='/invitations')return json([])
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(path==='/dashboard')return json({workspaceId:7,workspaces:2,activeWorkspaces:2,projects:0,activeProjects:0,totalTasks:0,completedTasks:0,progressPercent:0,myOpenTasks:0,overdueTasks:0,tasksByStatus:{BACKLOG:0,TODO:0,IN_PROGRESS:0,IN_REVIEW:0,DONE:0}})
    if(path==='/projects/21/members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp}])
    if(path==='/projects/21/board')return json({projectId:21,readOnly:false,revision:'1',columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:status==='TODO'?[task]:[]}))})
    if(path==='/tasks/31')return json(task)
    if(path==='/tasks/31/comments')return json([])
    if(path==='/tasks/31/attachments')return json({items:[],usedBytes:0,maxBytes:50000000,maxFiles:20,canWrite:true})
    if(path==='/search'){
      expect(route.request().headers().authorization).toBe('Bearer mock')
      const p=Object.fromEntries(url.searchParams);calls.push(p)
      if(p.q==='loi')return route.fulfill({status:500,json:{detail:'Test error'}})
      if(p.q==='cu')await new Promise(r=>setTimeout(r,800))
      const items=p.q==='moi'?[{...hit,title:'Kết quả mới'}]:p.q==='cu'?[{...hit,title:'Kết quả cũ'}]:p.q==='thiet ke'?[p.page==='1'?{...hit,id:32,title:'Trang thứ hai'}:hit]:[]
      return json({items,page:Number(p.page),hasMore:p.q==='thiet ke'&&p.page==='0'})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7')
  await page.getByRole('button',{name:'Tìm trang và dự án'}).click()
  return calls
}
test('global results, filters, pagination and task deep link across workspaces',async({page})=>{
  const calls=await fixture(page)
  const input=page.getByRole('combobox',{name:'Tìm nhanh'})
  await expect(input).toBeFocused()
  await input.fill('t')
  await expect(page.getByText('Nhập ít nhất 2 ký tự để tìm dữ liệu.')).toBeVisible()
  expect(calls).toHaveLength(0)
  await input.fill('thiet ke')
  await expect(page.getByRole('option',{name:/Thiết kế website/})).toBeVisible()
  await page.getByRole('group',{name:'Loại kết quả'}).getByRole('button',{name:'Công việc'}).click()
  await page.getByLabel('Phạm vi tìm kiếm').selectOption('9')
  await page.getByLabel('Trạng thái',{exact:true}).selectOption('TODO')
  await page.getByLabel('Ưu tiên',{exact:true}).selectOption('HIGH')
  await page.getByLabel('Việc được giao cho tôi').check()
  await expect.poll(()=>calls.at(-1)).toMatchObject({q:'thiet ke',type:'TASK',workspaceId:'9',status:'TODO',priority:'HIGH',mine:'true'})
  await page.getByRole('button',{name:'Sau',exact:true}).click()
  await expect(page.getByRole('option',{name:/Trang thứ hai/})).toBeVisible()
  await page.getByRole('button',{name:'Trước',exact:true}).click()
  await expect(page.getByRole('option',{name:/Thiết kế website/})).toBeVisible()
  await input.focus()
  await input.press('Enter')
  await expect(page).toHaveURL(/\/w\/9\/p\/21\?task=31$/)
  await expect(page.getByRole('dialog',{name:'Công việc #31'})).toBeVisible()
})
test('cancels stale searches, handles errors, mobile and Escape',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  const calls=await fixture(page)
  const input=page.getByRole('combobox',{name:'Tìm nhanh'})
  await input.fill('cu')
  await expect.poll(()=>calls.at(-1)?.q).toBe('cu')
  await input.fill('moi')
  await expect(page.getByRole('option',{name:/Kết quả mới/})).toBeVisible()
  await page.waitForTimeout(850)
  await expect(page.getByRole('option',{name:/Kết quả cũ/})).toHaveCount(0)
  await input.fill('loi')
  await expect(page.getByRole('alert')).toContainText('Test error')
  const before=calls.length
  await page.getByRole('button',{name:'Thử lại'}).click()
  await expect.poll(()=>calls.length).toBeGreaterThan(before)
  expect(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy()
  await input.focus()
  await input.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
