import { test, expect } from '@playwright/test'

const stamp='2026-12-01T08:00:00Z'
const me={id:1,fullName:'Thế Tú Nguyễn',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const owner={userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp}
const guest={userId:2,fullName:'Đặng Minh Anh',role:'MEMBER',joinedAt:stamp}
const third={userId:3,fullName:'Lê Văn Nam',role:'MEMBER',joinedAt:stamp}
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,{role='OWNER',failOnce=false}={}){
  const projects=[{...project,myRole:role}]
  const members=new Map([[21,[owner]]])
  const calls={create:0,adds:[],task:undefined}
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(), path=new URL(req.url()).pathname.replace('/api/v1',''), method=req.method()
    const json=value=>route.fulfill({json:value})
    if(/^\/projects\/\d+\/organization$/.test(path))return json({labels:[],tasks:{},canManage:false})
    if(/^\/tasks\/\d+\/organization$/.test(path))return json({labels:[],labelIds:[],subtasks:[],canEdit:false})
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([{...space,myRole:role}])
    if(path==='/invitations')return json([])
    if(path==='/workspaces/7/members')return json([owner,guest,third])
    if(path==='/workspaces/7/projects'){
      if(method==='POST'){calls.create++; const p={...project,...req.postDataJSON(),id:22};projects.push(p);members.set(22,[owner]);return json(p)}
      return json(projects)
    }
    const match=path.match(/^\/projects\/(\d+)\/(members|board|tasks|progress)$/)
    if(match){
      const id=Number(match[1]), kind=match[2]
      if(kind==='members'){
        if(method==='POST'){
          const {userId}=req.postDataJSON();calls.adds.push(userId)
          if(failOnce&&userId===3){failOnce=false;return route.fulfill({status:500,json:{detail:'Test failure'}})}
          const m=[owner,guest,third].find(m=>m.userId===userId)
          members.get(id).push(m);return json(m)
        }
        return json(members.get(id))
      }
      if(kind==='board')return json({projectId:id,readOnly:false,revision:'mock',columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:[]}))})
      if(kind==='progress')return json({totalTasks:0,completedTasks:0,progressPercent:0})
      if(kind==='tasks'&&method==='POST'){calls.task=req.postDataJSON();return json({...calls.task,id:99,projectId:id,version:0})}
      return json({items:[],page:0,size:100,totalElements:0,totalPages:0})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/p/21')
  return calls
}
test('quick add from task form preserves draft and assignment uses project membership',async({page})=>{
  const calls=await fixture(page)
  await expect(button(page,'Thành viên dự án')).toContainText('1 thành viên')
  await button(page,'Thêm việc').first().click()
  const dialog=page.getByRole('dialog',{name:'Tạo công việc'})
  await dialog.locator('[name=title]').fill('Bản nháp')
  await button(dialog,'Giao cho').click()
  await dialog.getByLabel('Tìm người phụ trách').fill('dang minh')
  await expect(dialog.getByText('Không tìm thấy thành viên.')).toBeVisible()
  await dialog.getByLabel('Tìm người phụ trách').press('Escape')
  await button(dialog,'Thêm thành viên dự án').click()
  await dialog.getByLabel('Tìm thành viên không gian').fill('dang minh')
  await dialog.getByRole('checkbox',{name:/Đặng Minh Anh/}).check()
  await button(dialog,'Thêm vào dự án').click()
  await expect(dialog.getByText('Đã thêm 1 thành viên.')).toBeVisible()
  await expect(dialog.locator('[name=title]')).toHaveValue('Bản nháp')
  await expect(button(dialog,'Giao cho')).toContainText('Đặng Minh Anh')
  await button(dialog,'Tạo công việc').click()
  await expect(dialog).toHaveCount(0)
  expect(calls.task.assigneeId).toBe(2)
  expect(calls.adds).toEqual([2])
  await expect(button(page,'Thành viên dự án')).toContainText('2 thành viên')
})
test('project creation retries only failed members without recreating project',async({page})=>{
  const calls=await fixture(page,{failOnce:true})
  await page.getByRole('link',{name:'Tổng quan',exact:true}).click()
  await button(page,'Tạo dự án').click()
  const dialog=page.getByRole('dialog',{name:'Tạo dự án'})
  await dialog.locator('input[name=name]').fill('Dự án mới')
  await dialog.getByRole('checkbox',{name:/Đặng Minh Anh/}).check()
  await dialog.getByRole('checkbox',{name:/Lê Văn Nam/}).check()
  await button(dialog,'Tạo dự án').click()
  await expect(dialog.getByText('Dự án đã được tạo:',{exact:false}).first()).toBeVisible()
  await button(dialog,'Thử thêm lại').click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/p\/22$/)
  expect(calls.create).toBe(1)
  expect(calls.adds).toEqual([2,3,3])
})
test('ordinary member cannot access assignment or add-member controls',async({page})=>{
  await fixture(page,{role:'MEMBER'})
  await expect(button(page,'Thêm thành viên')).toHaveCount(0)
  await button(page,'Thành viên dự án').click()
  await expect(button(page,'Thêm vào dự án')).toHaveCount(0)
  await button(page,'Đóng').click()
  await button(page,'Thêm việc').first().click()
  await expect(button(page,'Giao cho')).toHaveCount(0)
  await expect(button(page,'Thêm thành viên dự án')).toHaveCount(0)
})
test('board member dialog supports mobile, search and adding several people',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  const calls=await fixture(page)
  await expect(button(page,'Thành viên dự án')).toContainText('1 thành viên')
  await button(page,'Thêm thành viên').click()
  const dialog=page.getByRole('dialog',{name:'Thành viên dự án'})
  await dialog.getByRole('checkbox',{name:/Đặng Minh Anh/}).check()
  await dialog.getByRole('checkbox',{name:/Lê Văn Nam/}).check()
  await button(dialog,'Thêm vào dự án').click()
  await expect(dialog.getByText('Đã thêm 2 thành viên.')).toBeVisible()
  await expect(dialog.getByText('Không còn thành viên để thêm.',{exact:false})).toBeVisible()
  await button(dialog,'Đóng').click()
  await expect(button(page,'Thành viên dự án')).toContainText('3 thành viên')
  expect(calls.adds).toEqual([2,3])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
})
