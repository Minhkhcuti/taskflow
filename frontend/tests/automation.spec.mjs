import {test,expect} from '@playwright/test'
const now='2027-01-01T10:00:00Z'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:now,updatedAt:now}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:now,updatedAt:now}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,readonly=false){
  let rules=[],runs=[],seq=1
  if(readonly)rules=[{id:1,name:'Kiểm duyệt',trigger:'STATUS_CHANGED',conditionStatus:'IN_REVIEW',conditionPriority:null,action:'NOTIFY',targetUserId:null,targetPriority:null,enabled:true,version:0,actorId:1}]
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.replace('/api/v1',''),method=req.method(),json=value=>route.fulfill({json:value})
    if(p==='/auth/refresh')return json({accessToken:'mock'})
    if(p==='/users/me')return json(me)
    if(p==='/workspaces')return json([{...space,myRole:readonly?'MEMBER':'OWNER'}])
    if(p==='/workspaces/7/projects')return json([project])
    if(p==='/invitations')return json([])
    if(p==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(p==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(p==='/time/active')return json({active:null,serverNow:now})
    if(p==='/projects/21/members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:now},{userId:2,fullName:'Minh',role:'MEMBER',joinedAt:now}])
    if(p==='/projects/21/organization')return json({labels:[],tasks:{},canManage:!readonly})
    if(p==='/projects/21/planning')return json({tasks:[],dependencies:[],milestones:[],canManage:!readonly,today:'2027-01-01'})
    if(p==='/projects/21/automation'){
      if(method==='POST'){const r={...req.postDataJSON(),id:seq++,version:0,actorId:1};rules.push(r);runs.push({id:seq++,ruleName:r.name,trigger:r.trigger,taskId:31,taskTitle:'Thiết kế API',state:'SUCCEEDED',result:'EXECUTED',createdAt:now,finishedAt:now});return json(r)}
      return json({rules,runs,nextBefore:null,canManage:!readonly})
    }
    if(p.startsWith('/projects/21/automation/')){
      const id=Number(p.split('/').at(-1)),r=rules.find(x=>x.id===id)
      if(method==='PUT'){expect(req.postDataJSON().version).toBe(r.version);Object.assign(r,req.postDataJSON(),{version:r.version+1});return json(r)}
      expect(Number(url.searchParams.get('version'))).toBe(r.version);rules=rules.filter(x=>x.id!==id);return route.fulfill({status:204})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/p/21?view=automation')
}
test('create from preset, configure, edit, disable, delete, history and mobile',async({page})=>{
  await fixture(page)
  await page.getByRole('button',{name:/Phân công tự động/}).click()
  const dialog=page.getByRole('dialog',{name:'Tạo quy tắc'})
  await dialog.getByLabel('Tên quy tắc').fill('Phân công mới')
  await dialog.getByLabel('Người nhận').selectOption('2')
  await button(dialog,'Tạo quy tắc').click()
  await expect(page.locator('.auto-rule')).toContainText('Minh')
  await expect(page.locator('.auto-run')).toContainText('Thành công')
  await expect(page.locator('.auto-run time')).toContainText('17:00')
  await button(page,'Sửa Phân công mới').click()
  const edit=page.getByRole('dialog',{name:'Sửa quy tắc'})
  await edit.getByLabel('Tên quy tắc').fill('Ưu tiên quá hạn')
  await edit.getByLabel('Sự kiện').selectOption('OVERDUE')
  await edit.getByLabel('Hành động').selectOption('SET_PRIORITY')
  await edit.getByLabel('Ưu tiên mới').selectOption('URGENT')
  await button(edit,'Lưu thay đổi').click()
  await expect(page.locator('.auto-rule')).toContainText('Khẩn cấp')
  await page.getByRole('switch').click()
  await expect(page.getByRole('switch')).toHaveAttribute('aria-checked','false')
  await button(page,'Đang bật').click()
  await expect(page.locator('.auto-rule')).toHaveCount(0)
  await button(page,'Tất cả').click()
  if(process.env.AUTOMATION_SCREENSHOT)await page.screenshot({path:process.env.AUTOMATION_SCREENSHOT,fullPage:true})
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy()
  await button(page,'Xóa Ưu tiên quá hạn').click()
  await button(page.getByRole('dialog',{name:'Xóa quy tắc'}),'Xóa quy tắc').click()
  await expect(page.locator('.auto-rule')).toHaveCount(0)
  await expect(page.locator('.auto-run')).toHaveCount(1)
})
test('read-only member cannot manage rules',async({page})=>{
  await fixture(page,true)
  await expect(page.locator('.auto-rule')).toContainText('Kiểm duyệt')
  await expect(button(page,'Tạo quy tắc')).toHaveCount(0)
  await expect(page.getByRole('switch')).toHaveCount(0)
})
