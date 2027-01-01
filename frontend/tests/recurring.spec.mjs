import {test,expect} from '@playwright/test'
const now='2027-01-01T10:00:00Z'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:now,updatedAt:now}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:now,updatedAt:now}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const sample={id:1,title:'Báo cáo tuần',description:null,priority:'HIGH',assigneeId:2,cadence:'WEEKLY',intervalCount:1,anchorDate:'2027-01-01',runTime:'09:00',dueAfterDays:2,enabled:true,nextRunAt:'2027-01-08T02:00:00Z',version:0,actorId:1}
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,readonly=false){
  let rules=readonly?[{...sample}]:[],runs=[]
  const calls=[]
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.replace('/api/v1',''),method=req.method(),json=value=>route.fulfill({json:value})
    if(p==='/auth/refresh')return json({accessToken:'mock'})
    if(p==='/users/me')return json(me)
    if(p==='/workspaces')return json([{...space,myRole:readonly?'MEMBER':'OWNER'}])
    if(p==='/workspaces/7/projects')return json([{...project,myRole:readonly?'MEMBER':'OWNER'}])
    if(p==='/invitations')return json([])
    if(p==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(p==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(p==='/time/active')return json({active:null,serverNow:now})
    if(p==='/projects/21/members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:now},{userId:2,fullName:'Minh',role:'MEMBER',joinedAt:now}])
    if(p==='/projects/21/organization')return json({labels:[],tasks:{},canManage:!readonly})
    if(p==='/projects/21/planning')return json({tasks:[],dependencies:[],milestones:[],canManage:!readonly,today:'2027-01-01'})
    if(p==='/projects/21/recurring'){
      if(method==='POST'){const body=req.postDataJSON();calls.push(body);const r={...body,id:1,version:0,actorId:1,nextRunAt:'2027-01-08T02:00:00Z'};rules.push(r);runs.push({id:1,title:r.title,taskId:31,taskTitle:r.title,state:'SUCCEEDED',result:'CREATED',scheduledAt:now,finishedAt:now});return json(r)}
      return json({rules,runs,nextBefore:null,canManage:!readonly})
    }
    if(p==='/projects/21/recurring/1'){
      const r=rules[0]
      if(method==='PUT'){expect(req.postDataJSON().version).toBe(r.version);Object.assign(r,req.postDataJSON(),{version:r.version+1,nextRunAt:req.postDataJSON().enabled?'2027-01-08T02:00:00Z':null});return json(r)}
      expect(Number(url.searchParams.get('version'))).toBe(r.version);rules=[];return route.fulfill({status:204})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/p/21?view=recurring')
  return calls
}
test('create monthly rule, edit, pause, resume, history, delete and mobile',async({page})=>{
  const calls=await fixture(page)
  await button(page,'Tạo lịch định kỳ').click()
  let d=page.getByRole('dialog',{name:'Tạo lịch định kỳ'})
  await d.getByLabel('Tiêu đề công việc').fill('Báo cáo tháng')
  await d.getByLabel('Người phụ trách').selectOption('2')
  await d.getByLabel('Hạn sau khi tạo (ngày)').fill('2')
  await button(d,'Hằng tháng').click()
  await d.getByLabel('Ngày bắt đầu').fill('2027-01-31')
  await d.getByLabel('Giờ chạy (UTC+7)').fill('09:00')
  await expect(d.getByText('Tháng thiếu ngày sẽ chạy vào ngày cuối tháng.')).toBeVisible()
  await button(d,'Tạo lịch').click()
  await expect(page.locator('.rec-rule')).toContainText('Báo cáo tháng')
  expect(calls[0]).toMatchObject({cadence:'MONTHLY',assigneeId:2,anchorDate:'2027-01-31',runTime:'09:00',dueAfterDays:2})
  await expect(page.locator('.rec-run')).toContainText('17:00')
  await button(page,'Sửa Báo cáo tháng').click()
  d=page.getByRole('dialog',{name:'Sửa lịch định kỳ'})
  await d.getByLabel('Tiêu đề công việc').fill('Báo cáo dự án')
  await button(d,'Lưu thay đổi').click()
  await expect(page.locator('.rec-title')).toContainText('Báo cáo dự án')
  await page.locator('.rec-actions').getByRole('button',{name:'Tạm dừng',exact:true}).click()
  await expect(page.locator('.rec-state').first()).toHaveText('Tạm dừng')
  await button(page,'Đang bật').click()
  await expect(page.locator('.rec-rule')).toHaveCount(0)
  await button(page,'Tất cả').click()
  await button(page,'Bật lại').click()
  await expect(page.locator('.rec-state').first()).toHaveText('Đang bật')
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy()
  await button(page,'Xóa Báo cáo dự án').click()
  await button(page.getByRole('dialog',{name:'Xóa lịch định kỳ'}),'Xóa lịch').click()
  await expect(page.locator('.rec-rule')).toHaveCount(0)
  await expect(page.locator('.rec-run')).toHaveCount(1)
})
test('member can view schedules but cannot modify',async({page})=>{
  await fixture(page,true)
  await expect(page.locator('.rec-rule')).toContainText(sample.title)
  await expect(button(page,'Tạo lịch định kỳ')).toHaveCount(0)
  await expect(page.locator('.rec-actions')).toHaveCount(0)
})
