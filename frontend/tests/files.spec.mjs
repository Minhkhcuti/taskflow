import { test, expect } from '@playwright/test'
const stamp='2026-12-31T10:00:00Z'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP438AARAwQCgAt7gX9iz9uhAAAAABJRU5ErkJggg==','base64')
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,{readOnly=false,account=false}={}){
  let me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp,avatarRevision:null}
  const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:readOnly?'MEMBER':'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
  const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
  const task={id:31,title:'Thiết kế',projectId:21,description:null,status:'TODO',priority:'MEDIUM',creatorId:1,assigneeId:1,startDate:null,dueDate:null,position:0,version:0,createdAt:stamp,updatedAt:stamp,canEdit:!readOnly,canAssign:!readOnly,canDelete:!readOnly}
  let rows=[{id:1,filename:'Ảnh mẫu.png',mediaType:'image/png',sizeBytes:png.length,uploaderId:1,uploaderName:me.fullName,createdAt:stamp}]
  const calls={upload:0,remove:0,avatar:0,download:0}
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**', async route=>{
    const req=route.request(),path=new URL(req.url()).pathname.replace('/api/v1',''),method=req.method()
    const json=value=>route.fulfill({json:value})
    if(/^\/projects\/\d+\/organization$/.test(path))return json({labels:[],tasks:{},canManage:false})
    if(/^\/tasks\/\d+\/organization$/.test(path))return json({labels:[],labelIds:[],subtasks:[],canEdit:false})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/users/me/avatar'){
      if(method==='PUT'){expect(req.headers()['content-type']).toContain('multipart/form-data; boundary=');calls.avatar++;me={...me,avatarRevision:'rev-1'};return json(me)}
      if(method==='DELETE'){me={...me,avatarRevision:null};return json(me)}
    }
    if(path==='/users/1/avatar'){expect(req.headers().authorization).toBe('Bearer mock');return route.fulfill({body:png,contentType:'image/png'})}
    if(path==='/workspaces')return json([space])
    if(path==='/workspaces/7/projects')return json([project])
    if(path==='/invitations')return json([])
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(path==='/projects/21/members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp,avatarRevision:me.avatarRevision}])
    if(path==='/projects/21/board')return json({projectId:21,readOnly:false,revision:'1',columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:status==='TODO'?[task]:[]}))})
    if(path==='/projects/21/files'){const q=new URL(req.url()).searchParams.get('q')||'';const matching=rows.filter(f=>f.filename.toLowerCase().includes(q.toLowerCase()));return json({items:matching.map(file=>({file,taskId:31,taskTitle:task.title})),total:rows.length,totalBytes:rows.reduce((n,f)=>n+f.sizeBytes,0),matching:matching.length,page:0,size:30})}
    if(path==='/tasks/31')return json(task)
    if(path==='/tasks/31/comments')return json([])
    if(path==='/tasks/31/attachments'){
      if(method==='POST'){expect(req.headers()['content-type']).toContain('multipart/form-data; boundary=');expect(req.headers().authorization).toBe('Bearer mock');calls.upload++;const f={id:2,filename:'Ghi chú.txt',mediaType:'text/plain',sizeBytes:10,uploaderId:1,uploaderName:me.fullName,createdAt:stamp};rows=[f,...rows];return json(f)}
      return json({items:rows,usedBytes:rows.reduce((sum,f)=>sum+f.sizeBytes,0),maxBytes:50*1024*1024,maxFiles:20,canWrite:!readOnly})
    }
    if(path==='/tasks/31/attachments/1/download'){calls.download++;expect(req.headers().authorization).toBe('Bearer mock');return route.fulfill({body:png,contentType:'application/octet-stream'})}
    if(path==='/tasks/31/attachments/2'&&method==='DELETE'){calls.remove++;rows=rows.filter(f=>f.id!==2);return route.fulfill({status:204})}
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto(account?'/account':'/w/7/p/21?task=31')
  return calls
}
test('attachments upload, preview, download, delete and validation',async({page})=>{
  const calls=await fixture(page)
  const panel=page.getByRole('region',{name:'Tệp đính kèm'})
  await expect(panel.getByText('Ảnh mẫu.png',{exact:true})).toBeVisible()
  await button(panel,'Xem ảnh Ảnh mẫu.png').click()
  await expect(panel.getByRole('img',{name:'Ảnh mẫu.png'})).toBeVisible()
  await button(panel,'Đóng xem trước').click()
  const downloading=page.waitForEvent('download')
  await button(panel,'Tải xuống Ảnh mẫu.png').click()
  expect((await downloading).suggestedFilename()).toBe('Ảnh mẫu.png')
  await panel.getByLabel('Chọn tệp đính kèm').setInputFiles({name:'invalid.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')})
  await expect(panel.getByText('Định dạng tệp không được hỗ trợ.',{exact:true})).toBeVisible()
  expect(calls.upload).toBe(0)
  await panel.getByLabel('Chọn tệp đính kèm').setInputFiles({name:'Ghi chú.txt',mimeType:'text/plain',buffer:Buffer.from('Test notes')})
  await expect(panel.getByText('Ghi chú.txt',{exact:true})).toBeVisible()
  expect(calls.upload).toBe(1)
  await button(panel,'Xóa tệp Ghi chú.txt').click()
  await button(panel,'Xác nhận xóa').click()
  await expect(panel.getByText('Ghi chú.txt',{exact:true})).toHaveCount(0)
  expect(calls.remove).toBe(1)
})
test('readonly users can download but cannot add or delete files on mobile',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await fixture(page,{readOnly:true})
  const panel=page.getByRole('region',{name:'Tệp đính kèm'})
  await expect(button(panel,'Tải xuống Ảnh mẫu.png')).toBeVisible()
  await expect(button(panel,'Thêm tệp')).toHaveCount(0)
  await expect(button(panel,'Xóa tệp Ảnh mẫu.png')).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
})
test('avatar preview, upload updates sidebar and removal restores initials',async({page})=>{
  const calls=await fixture(page,{account:true})
  await expect(page.getByRole('heading',{name:'Tài khoản cá nhân'})).toBeVisible()
  await page.getByLabel('Chọn ảnh đại diện').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:png})
  await expect(page.getByRole('img',{name:'Ảnh đại diện xem trước'})).toBeVisible()
  await button(page,'Lưu ảnh').click()
  await expect(page.getByText('Đã cập nhật ảnh đại diện.',{exact:true})).toBeVisible()
  await expect(page.locator('.avatar-settings .avatar-photo')).toBeVisible()
  expect(calls.avatar).toBe(1)
  await button(page,'Xóa ảnh').click()
  await button(page,'Xác nhận xóa').click()
  await expect(page.getByText('Đã xóa ảnh đại diện.',{exact:true})).toBeVisible()
  await expect(page.locator('.avatar-settings .avatar-photo')).toHaveCount(0)
})

test('project file library search and open task',async({page})=>{
  await fixture(page)
  await button(page,'Đóng').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page,'Tệp').click()
  const library=page.getByRole('region',{name:'Thư viện tệp dự án'})
  await expect(library.getByText('Ảnh mẫu.png',{exact:true})).toBeVisible()
  await library.getByRole('searchbox').fill('không tìm thấy')
  await expect(library.getByText('Không tìm thấy tệp',{exact:true})).toBeVisible()
  await library.getByRole('searchbox').fill('')
  await button(library,'Mở công việc').click()
  await expect(page.getByRole('region',{name:'Tệp đính kèm'})).toBeVisible()
})
