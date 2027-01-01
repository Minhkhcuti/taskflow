import {test,expect} from '@playwright/test'
const now='2027-01-01T10:00:00Z'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:now,updatedAt:now}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:now,updatedAt:now}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
async function fixture(page,role='OWNER'){
  const calls=[]
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.replace('/api/v1',''),json=value=>route.fulfill({json:value})
    if(p==='/auth/refresh')return json({accessToken:'mock'})
    if(p==='/users/me')return json(me)
    if(p==='/workspaces')return json([{...space,myRole:role}])
    if(p==='/workspaces/7/projects')return json([{...project,myRole:role}])
    if(p==='/invitations')return json([])
    if(p==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(p==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(p==='/time/active')return json({active:null,serverNow:now})
    if(p==='/workspaces/7/exports/summary'){
      expect(role).toBe('OWNER')
      return json({projects:1,tasks:20,deletedTasks:3,files:2,fileBytes:1024,limitBytes:48*1024*1024})
    }
    if(p==='/workspaces/7/exports/tasks'||p==='/workspaces/7/exports/backup'){
      calls.push({path:p,params:Object.fromEntries(url.searchParams)})
      return route.fulfill({status:200,contentType:'application/octet-stream',body:'sample-data'})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/exports')
  return calls
}
test('export filtered spreadsheets and confirmed workspace backup',async({page})=>{
  const calls=await fixture(page)
  await expect(page.getByRole('heading',{name:'Xuất dữ liệu',exact:true})).toBeVisible()
  await page.getByRole('combobox',{name:'Dự án',exact:true}).selectOption('21')
  await page.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('TODO')
  await page.getByRole('combobox',{name:'Ưu tiên',exact:true}).selectOption('HIGH')
  await page.getByLabel('Tìm theo tiêu đề').fill('Tài liệu')
  const d1=page.waitForEvent('download')
  await page.getByRole('button',{name:'Tải Excel',exact:true}).click()
  expect((await d1).suggestedFilename()).toBe('taskflow-tasks-7.xlsx')
  expect(calls[0].params).toEqual({format:'xlsx',status:'TODO',priority:'HIGH',q:'Tài liệu',projectId:'21'})
  await page.getByRole('button',{name:/^CSV/}).click()
  const d2=page.waitForEvent('download')
  await page.getByRole('button',{name:'Tải CSV',exact:true}).click()
  expect((await d2).suggestedFilename()).toBe('taskflow-tasks-7.csv')
  await page.getByLabel(/Kèm nội dung tệp đính kèm/).check()
  await page.getByRole('button',{name:'Tải bản sao lưu ZIP'}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog.getByRole('button',{name:'Xác nhận tải ZIP'})).toBeDisabled()
  await dialog.getByRole('checkbox').check()
  const d3=page.waitForEvent('download')
  await dialog.getByRole('button',{name:'Xác nhận tải ZIP'}).click()
  expect((await d3).suggestedFilename()).toBe('taskflow-workspace-7-backup.zip')
  expect(calls[2].params).toEqual({includeFiles:'true'})
  await page.setViewportSize({width:390,height:844})
  await expect(page.getByRole('heading',{name:'Sao lưu workspace'})).toBeVisible()
})
test('member can export visible tasks but cannot see workspace backup',async({page})=>{
  await fixture(page,'MEMBER')
  await expect(page.getByRole('button',{name:'Tải Excel'})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Sao lưu workspace'})).toHaveCount(0)
})
