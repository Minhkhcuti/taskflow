import {test,expect} from '@playwright/test'
const stamp='2027-01-01T08:00:00Z'
const me={id:1,fullName:'Thế Tú Nguyễn',email:'owner@example.test',systemRole:'USER',createdAt:stamp,updatedAt:stamp}
const space={id:7,name:'Studio',description:null,status:'ACTIVE',myRole:'OWNER',createdBy:1,createdAt:stamp,updatedAt:stamp}
const project={...space,id:21,name:'Website',workspaceId:7,workspaceStatus:'ACTIVE',projectMember:true}
const owner={userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp}
const task={id:99,projectId:21,creatorId:1,assigneeId:1,title:'Thiết kế',description:null,status:'TODO',priority:'MEDIUM',version:0,position:1024,createdAt:stamp,updatedAt:stamp,canEdit:true,canDelete:true}
async function fixture(page,role='OWNER'){
  const projects=[{...project,myRole:role}]
  const fields=[{id:1,name:'Story points',kind:'NUMBER',options:[],version:0}]
  const values=[],templates=[]
  const calls={instantiate:0,create:0}
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname.replace('/api/v1',''),method=req.method(),json=value=>route.fulfill({json:value})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json(me)
    if(path==='/workspaces')return json([{...space,myRole:role}])
    if(path==='/workspaces/7/projects'){if(method==='POST')calls.create++; return json(projects)}
    if(path==='/workspaces/7/members'||/^\/projects\/\d+\/members$/.test(path))return json([owner])
    if(path==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(path==='/invitations')return json([])
    if(path==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(/^\/projects\/\d+\/board$/.test(path))return json({projectId:21,readOnly:false,revision:'mock',columns:['BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE'].map(status=>({status,tasks:status==='TODO'?[task]:[]}))})
    if(path==='/projects/21/custom-fields'){
      if(method==='POST'){const f={...req.postDataJSON(),id:fields.length+1,version:0};fields.push(f);return json(f)}
      return json({fields,canManage:role==='OWNER'})
    }
    if(path==='/tasks/99')return json({...task,canEdit:role==='OWNER'})
    if(path==='/tasks/99/custom-fields')return json({fields,values,canEdit:role==='OWNER'})
    if(/^\/tasks\/99\/custom-fields\/\d+$/.test(path)){
      const v={fieldId:Number(path.split('/').at(-1)),value:req.postDataJSON().value,version:req.postDataJSON().version+1}
      values.push(v);return json(v)
    }
    if(path==='/projects/21/project-templates'){const t={id:11,name:req.postDataJSON().name,description:'Mô tả mẫu',taskCount:1,fieldCount:fields.length,labelCount:0};templates.push(t);return json(t)}
    if(path==='/workspaces/7/project-templates')return json(templates)
    if(path==='/workspaces/7/project-templates/11/instantiate'){calls.instantiate++;const p={...project,...req.postDataJSON(),id:22};projects.push(p);return json(p)}
    if(/\/progress$/.test(path))return json({totalTasks:1,completedTasks:0,progressPercent:0})
    if(/\/tasks$/.test(path))return json({items:[task],page:0,size:100,totalElements:1,totalPages:1})
    if(/\/organization$/.test(path))return json(path.startsWith('/tasks')?{labels:[],labelIds:[],subtasks:[],canEdit:false}:{labels:[],tasks:{},canManage:false})
    if(/\/activity$/.test(path))return json({items:[],nextBeforeId:null})
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/w/7/p/21')
  return {calls,fields,values}
}
test('create typed field, save template and create project from it',async({page})=>{
  const {calls,fields}=await fixture(page)
  await page.getByRole('button',{name:'Tùy chỉnh',exact:true}).click()
  let dialog=page.getByRole('dialog',{name:'Tùy chỉnh dự án'})
  await dialog.getByRole('button',{name:'Lựa chọn',exact:true}).click()
  await dialog.getByLabel('Tên trường',{exact:true}).fill('Giai đoạn')
  await dialog.getByLabel('Lựa chọn (mỗi dòng một giá trị)').fill('Thiết kế\nKiểm thử')
  await dialog.getByRole('button',{name:'Thêm trường',exact:true}).click()
  await expect(dialog.getByText('Giai đoạn',{exact:true})).toBeVisible()
  expect(fields[1].options).toEqual(['Thiết kế','Kiểm thử'])
  await dialog.getByRole('button',{name:'Mẫu dự án',exact:true}).click()
  await dialog.getByLabel('Tên mẫu').fill('Mẫu thiết kế')
  await dialog.getByRole('button',{name:'Lưu mẫu',exact:true}).click()
  await expect(dialog.getByRole('status')).toContainText('Mẫu thiết kế')
  await dialog.getByRole('button',{name:'Đóng'}).click()
  await page.getByRole('link',{name:'Dự án',exact:true}).first().click()
  await page.getByRole('button',{name:'Tạo dự án',exact:true}).click()
  dialog=page.getByRole('dialog',{name:'Tạo dự án'})
  await dialog.getByRole('button',{name:/^Mẫu thiết kế/}).click()
  await expect(dialog.locator('[name=name]')).toHaveValue('Mẫu thiết kế')
  await expect(dialog.locator('[name=description]')).toHaveValue('Mô tả mẫu')
  await dialog.locator('[name=name]').fill('Dự án mới')
  await dialog.getByRole('button',{name:'Tạo dự án',exact:true}).click()
  await expect(page).toHaveURL(/\/p\/22$/)
  expect(calls).toEqual({instantiate:1,create:0})
})
test('task field sends value and version',async({page})=>{
  const {values}=await fixture(page)
  await page.goto('/w/7/p/21?task=99')
  const input=page.getByRole('textbox',{name:'Story points',exact:true})
  await input.fill('5')
  await page.getByRole('button',{name:'Lưu Story points'}).click()
  await expect(input).toHaveValue('5')
  await expect(page.getByRole('button',{name:'Lưu Story points'})).toHaveCount(0)
  expect(values).toEqual([{fieldId:1,value:'5',version:1}])
})
test('member cannot manage fields or save template',async({page})=>{
  await fixture(page,'MEMBER')
  await page.getByRole('button',{name:'Tùy chỉnh',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Tùy chỉnh dự án'})
  await expect(dialog.getByText('Story points',{exact:true})).toBeVisible()
  await expect(dialog.getByRole('button',{name:'Thêm trường',exact:true})).toHaveCount(0)
  await dialog.getByRole('button',{name:'Mẫu dự án',exact:true}).click()
  await expect(dialog.getByRole('button',{name:'Lưu mẫu',exact:true})).toHaveCount(0)
  await page.goto('/w/7/p/21?task=99')
  await expect(page.locator('.customTaskPanel')).toContainText('Story points')
  await expect(page.getByRole('textbox',{name:'Story points',exact:true})).toHaveCount(0)
})
