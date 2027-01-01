import {test,expect} from '@playwright/test'
const stamp='2027-01-01T10:00:00Z'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const task={id:31,title:'Thiết kế website',projectId:21,description:'Thiết kế giao diện',status:'TODO',priority:'HIGH',creatorId:1,assigneeId:1,startDate:null,dueDate:null,position:0,version:1,createdAt:stamp,updatedAt:stamp,canEdit:true,canAssign:true,canDelete:true}
const second={...task,id:32,title:'Kiểm thử API',position:1}
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,{readonly=false}={}){
  let labels=[{id:11,name:'Frontend',color:'BLUE',version:0}], labelIds=[], subs=[], next=12
  if(readonly){labelIds=[11];subs=[{id:50,title:'Thiết kế bố cục',done:false,version:0}]}
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1',''),method=req.method()
    const json=value=>route.fulfill({json:value}),empty=()=>route.fulfill({status:204})
    if(path==='/projects/21/planning')return json({tasks:[task,second].map(t=>({...t,milestoneId:null})),dependencies:[],milestones:[],canManage:!readonly,today:'2027-01-01'})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([{...space,myRole:readonly?'MEMBER':'OWNER'}])
    if(path==='/workspaces/7/projects')return json([project])
    if(path==='/invitations')return json([])
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(path==='/projects/21/members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp}])
    if(path==='/projects/21/board')return json({projectId:21,readOnly:false,revision:'1',columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:status==='TODO'?[{...task,canEdit:!readonly},second]:[]}))})
    if(path==='/projects/21/tasks'){
      const items=url.searchParams.has('labelId')?[task]:[task,second]
      return json({items,page:0,size:20,totalElements:items.length,totalPages:1})
    }
    if(path==='/projects/21/organization')return json({labels,tasks:{31:{labelIds,total:subs.length,completed:subs.filter(s=>s.done).length}},canManage:!readonly})
    if(path==='/tasks/31')return json({...task,canEdit:!readonly,canAssign:!readonly,canDelete:!readonly})
    if(path==='/time/active')return json({active:null,serverNow:stamp})
    if(path==='/tasks/31/time')return json({estimate:{minutes:0,version:0},totalSeconds:0,entryCount:0,entries:[],canEdit:!readonly})
    if(path==='/tasks/31/organization')return json({labels,labelIds,subtasks:subs,canEdit:!readonly})
    if(path==='/tasks/31/comments')return json([])
    if(path==='/tasks/31/attachments')return json({items:[],usedBytes:0,maxBytes:50000000,maxFiles:20,canWrite:!readonly})
    if(path==='/projects/21/labels'&&method==='POST'){
      const label={...req.postDataJSON(),id:next++,version:0};labels.push(label);return json(label)
    }
    if(path.startsWith('/projects/21/labels/')){
      const id=Number(path.split('/').at(-1))
      if(method==='PUT'){const old=labels.find(l=>l.id===id);Object.assign(old,req.postDataJSON(),{version:old.version+1});return json(old)}
      labels=labels.filter(l=>l.id!==id);labelIds=labelIds.filter(x=>x!==id);return empty()
    }
    if(path.startsWith('/tasks/31/labels/')){
      const id=Number(path.split('/').at(-1))
      labelIds=method==='PUT'?[...new Set([...labelIds,id])]:labelIds.filter(x=>x!==id);return empty()
    }
    if(path==='/tasks/31/subtasks'&&method==='POST'){
      const sub={id:next++,title:req.postDataJSON().title,version:0,done:false};subs.push(sub);return json(sub)
    }
    if(path.startsWith('/tasks/31/subtasks/')){
      const id=Number(path.split('/').at(-1))
      if(method==='PUT'){const old=subs.find(s=>s.id===id);expect(req.postDataJSON().version).toBe(old.version);Object.assign(old,req.postDataJSON(),{version:old.version+1});return json(old)}
      subs=subs.filter(s=>s.id!==id);return empty()
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/p/21')
}
test('labels CRUD and assignment, subtasks CRUD/progress, board and list filter',async({page})=>{
  await fixture(page)
  await button(page,'Nhãn dự án').click()
  const modal=page.getByRole('dialog',{name:'Nhãn dự án'})
  await modal.getByLabel('Tên nhãn').fill('Design')
  await button(modal,'Tím').click()
  await button(modal,'Tạo nhãn').click()
  await expect(button(modal,'Sửa nhãn Design')).toBeVisible()
  await button(modal,'Sửa nhãn Design').click()
  await modal.getByLabel('Tên nhãn').fill('UI Design')
  await button(modal,'Lưu nhãn').click()
  await expect(button(modal,'Sửa nhãn UI Design')).toBeVisible()
  await button(modal,'Đóng').click()
  await button(page,'Mở Thiết kế website').click()
  const task=page.getByRole('dialog',{name:'Công việc #31'})
  const org=task.getByRole('region',{name:'Nhãn và công việc con'})
  await button(org,'Chọn nhãn').click()
  await button(org,'UI Design').click()
  await expect(button(org,'UI Design')).toHaveAttribute('aria-pressed','true')
  await org.getByLabel('Tên việc con').fill('Phác thảo bố cục')
  await button(org,'Thêm').click()
  await expect(org.getByText('Phác thảo bố cục',{exact:true})).toBeVisible()
  await button(org,'Sửa việc con Phác thảo bố cục').click()
  await org.getByLabel('Sửa tiêu đề việc con').fill('Kiểm thử bố cục')
  await button(org,'Lưu việc con').click()
  await org.getByLabel('Hoàn thành Kiểm thử bố cục').click()
  await expect(org.getByLabel('Hoàn thành Kiểm thử bố cục')).toBeChecked()
  await expect(org.getByText('1/1 hoàn thành',{exact:true})).toBeVisible()
  await button(task,'Đóng').first().click()
  await expect(page.locator('[data-card="31"]')).toContainText('UI Design')
  await expect(page.locator('[data-card="31"]')).toContainText('1/1')
  await button(page,'Bộ lọc').click()
  await page.getByLabel('Lọc nhãn').selectOption({label:'UI Design'})
  await expect(button(page,'Mở Kiểm thử API')).toHaveCount(0)
  await button(page,'Danh sách').click()
  await expect(page.locator('.workRow')).toHaveCount(1)
  await expect(page.locator('.workRow')).toContainText('UI Design')
  await page.locator('.workRow').click()
  await button(org,'Xóa việc con Kiểm thử bố cục').click()
  await button(org,'Xóa').click()
  await expect(org.getByText('0/0 hoàn thành',{exact:true})).toBeVisible()
  await button(task,'Đóng').first().click()
  await button(page,'Nhãn dự án').click()
  await button(modal,'Xóa nhãn UI Design').click()
  await button(modal,'Xóa').click()
  await expect(button(modal,'Xóa nhãn UI Design')).toHaveCount(0)
})
test('member read-only labels and progress, mobile overflow',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await fixture(page,{readonly:true})
  await button(page,'Nhãn dự án').click()
  const modal=page.getByRole('dialog',{name:'Nhãn dự án'})
  await expect(modal.getByText('Frontend',{exact:true})).toBeVisible()
  await expect(button(modal,'Tạo nhãn')).toHaveCount(0)
  await button(modal,'Đóng').click()
  await button(page,'Mở Thiết kế website').click()
  const org=page.getByRole('region',{name:'Nhãn và công việc con'})
  await expect(org.getByLabel('Hoàn thành Thiết kế bố cục')).toBeDisabled()
  await expect(button(org,'Chọn nhãn')).toHaveCount(0)
  await expect(org.getByLabel('Tên việc con')).toHaveCount(0)
  expect(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy()
})
