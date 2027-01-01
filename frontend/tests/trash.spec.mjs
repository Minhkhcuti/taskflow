import {test,expect} from '@playwright/test'
const now='2027-01-01T10:00:00Z'
const me={id:1,fullName:'Thế Tú',email:'owner@example.test',systemRole:'USER',createdAt:now,updatedAt:now}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:now,updatedAt:now}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const sample={id:31,title:'Tài liệu dự án',status:'TODO',priority:'HIGH',deletedBy:'Thế Tú',deletedAt:now,restoreUntil:'2027-01-31T10:00:00Z',version:2,attachmentCount:1,commentCount:2,canRestore:true}
const button=(p,name)=>p.getByRole('button',{name,exact:true})
async function fixture(page,readonly=false){
  let items=[{...sample},{...sample,id:32,title:"Việc cũ",canRestore:false}]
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
    if(p==='/projects/21/trash'){
      const result=items.filter(i=>(url.searchParams.get('expiredOnly')!=='true'||!i.canRestore)&&i.title.toLowerCase().includes((url.searchParams.get('q')||'').toLowerCase()))
      return json({items:result,total:result.length,expired:items.filter(i=>!i.canRestore).length,fileBytes:items.length*100,page:0,size:20,canManage:!readonly})
    }
    if(p.startsWith('/projects/21/trash/')){
      const id=Number(p.split('/')[4]),item=items.find(i=>i.id===id)
      expect(Number(url.searchParams.get('version'))).toBe(item.version)
      if(method==='DELETE')expect(url.searchParams.get('confirm')).toBe('true')
      calls.push({id,method});items=items.filter(i=>i.id!==id);return route.fulfill({status:204})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/p/21?view=trash')
  return calls
}

test('recover and purge with confirmation, filtering and Vietnam time',async({page})=>{
  const calls=await fixture(page)
  await expect(page.getByRole('heading',{name:'Thùng rác dự án'})).toBeVisible()
  await expect(page.locator('.trash-row')).toHaveCount(2)
  await expect(page.locator('.trash-row').first()).toContainText('17:00')
  await expect(button(page,'Khôi phục Việc cũ')).toBeDisabled()
  await button(page,'Hết hạn').click()
  await expect(page.locator('.trash-row')).toHaveCount(1)
  await button(page,'Tất cả').click()
  await page.getByRole('searchbox',{name:'Tìm trong thùng rác'}).fill('Tài liệu')
  await expect(page.locator('.trash-row')).toHaveCount(1)
  await button(page,'Khôi phục Tài liệu dự án').click()
  await button(page.getByRole('dialog'),'Khôi phục').click()
  await expect(page.locator('.trash-result')).toContainText('Đã khôi phục')
  await page.getByRole('searchbox',{name:'Tìm trong thùng rác'}).fill('')
  await button(page,'Xóa vĩnh viễn Việc cũ').click()
  const dialog=page.getByRole('dialog',{name:'Xóa vĩnh viễn'})
  await expect(button(dialog,'Xóa vĩnh viễn')).toBeDisabled()
  await dialog.getByRole('checkbox').check()
  await button(dialog,'Xóa vĩnh viễn').click()
  await expect(page.getByText('Thùng rác trống')).toBeVisible()
  expect(calls).toEqual([{id:31,method:'POST'},{id:32,method:'DELETE'}])
  await page.setViewportSize({width:390,height:844})
  await expect(page.getByRole('heading',{name:'Thùng rác dự án'})).toBeVisible()
})
test('regular member cannot see trash tab',async({page})=>{
  await fixture(page,true)
  await expect(page.getByRole('button',{name:'Bảng',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Thùng rác',exact:true})).toHaveCount(0)
})
