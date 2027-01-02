import { test, expect } from '@playwright/test'

const stamp = '2026-12-01T08:00:00Z'
const me = { id: 1, fullName: 'Nguyễn Minh An', email: 'minh@example.test', systemRole: 'USER', createdAt: stamp, updatedAt: stamp }
const space = { id: 7, name: 'Studio Sáng Tạo', description: null, status: 'ACTIVE', myRole: 'OWNER', createdBy: 1, createdAt: stamp, updatedAt: stamp }
const second = { ...space, id: 9, name: 'Nhóm Đồ Án', myRole: 'MEMBER' }
const projects = [
  { ...space, id: 21, workspaceId: 7, workspaceStatus: 'ACTIVE', projectMember: true, name: 'Website sản phẩm', description: 'Thiết kế và triển khai trang giới thiệu sản phẩm.' },
  { ...space, id: 22, workspaceId: 7, workspaceStatus: 'ACTIVE', projectMember: true, name: 'Đồ án tốt nghiệp', description: 'Tài liệu, kiểm thử và nghiệm thu.' },
  { ...space, id: 23, workspaceId: 7, workspaceStatus: 'ACTIVE', projectMember: true, name: 'Ứng dụng di động', description: 'Hoàn thiện trải nghiệm trên điện thoại.' },
]
const isoDay = (offset) => { const d = new Date(); d.setDate(d.getDate()+offset); return d.toLocaleDateString('sv-SE') }
const task = (id, projectId, title, status, priority, dueDate) => ({id,projectId,title,status,priority,dueDate,creatorId:1,assigneeId:1,description:null,startDate:null,position:id,version:0,createdAt:stamp,updatedAt:stamp,canEdit:true,canAssign:true,canDelete:true})
const tasks = [
  task(31,21,'Rà soát thiết kế trang chủ','IN_PROGRESS','HIGH','2020-12-01'),
  task(32,21,'Điều chỉnh bố cục mobile','TODO','MEDIUM',isoDay(0)),
  task(33,22,'Viết tài liệu kiểm thử','IN_REVIEW','LOW',isoDay(2)),
  task(34,23,'Kiểm tra API danh sách','TODO','URGENT',isoDay(5)),
  task(35,22,'Chuẩn bị bản demo','BACKLOG','MEDIUM',null),
  task(36,23,'Đăng ký môi trường test','DONE','LOW',isoDay(0)),
]
const summary={workspaceId:7,workspaces:1,activeWorkspaces:1,projects:3,activeProjects:3,totalTasks:24,completedTasks:12,progressPercent:50,myOpenTasks:5,overdueTasks:2,tasksByStatus:{BACKLOG:3,TODO:4,IN_PROGRESS:3,IN_REVIEW:2,DONE:12}}
const zero={...summary,workspaceId:9,projects:0,activeProjects:0,totalTasks:0,completedTasks:0,progressPercent:0,myOpenTasks:0,overdueTasks:0,tasksByStatus:{BACKLOG:0,TODO:0,IN_PROGRESS:0,IN_REVIEW:0,DONE:0}}

async function fixture(page, options={}) {
  let calls=0
  await page.addInitScript(theme=>localStorage.setItem('tf-theme',theme),'light')
  await page.route('**/api/v1/**',async route=>{
    const u=new URL(route.request().url()), p=u.pathname.replace('/api/v1','')
    const json=value=>route.fulfill({json:value})
    if(/^\/projects\/\d+\/organization$/.test(p))return json({labels:[],tasks:{},canManage:false})
    if(/^\/tasks\/\d+\/organization$/.test(p))return json({labels:[],labelIds:[],subtasks:[],canEdit:false})
    if(p==='/time/active')return json({active:options.timer?{id:5,taskId:31,projectId:21,workspaceId:7,taskTitle:'Rà soát thiết kế trang chủ',startedAt:stamp}:null,serverNow:stamp})
    if(p==='/notifications')return json({items:[],unreadCount:0,nextBeforeId:null})
    if(p==='/collaboration/watch')return json({dataRevision:'0'.repeat(32),inboxRevision:'0'.repeat(32)})
    if(p==='/auth/refresh')return json({accessToken:'mock-session'})
    if(p==='/users/me')return json(me)
    if(p==='/workspaces')return json(options.empty?[]:[space,second])
    if(p==='/invitations')return json([])
    if(p==='/search'){
      const items=u.searchParams.get('q')==='do an'?[
        {type:'PROJECT',id:22,workspaceId:7,projectId:22,taskId:null,title:projects[1].name,workspaceName:space.name,projectName:projects[1].name,status:'ACTIVE'},
        {type:'WORKSPACE',id:9,workspaceId:9,projectId:null,taskId:null,title:second.name,workspaceName:second.name,status:'ACTIVE'}
      ]:[]
      return json({items,page:0,hasMore:false})
    }
    if(p==='/workspaces/7/projects')return json(projects)
    if(p==='/workspaces/9/projects')return json([])
    if(p==='/dashboard'){
      calls++
      if(options.error && calls===1)return route.fulfill({status:500,json:{detail:'Dashboard unavailable'}})
      return json(u.searchParams.get('workspaceId')==='9'?zero:summary)
    }
    const match=p.match(/^\/projects\/(\d+)\/(progress|tasks|board|members)$/)
    if(match){
      const id=Number(match[1])
      if(match[2]==='progress')return json({totalTasks:8,completedTasks:4,progressPercent:50})
      if(match[2]==='members')return json([{userId:1,fullName:me.fullName,role:'OWNER',joinedAt:stamp}])
      if(match[2]==='board')return json({projectId:id,readOnly:false,revision:'test',columns:Object.keys(summary.tasksByStatus).map(status=>({status,tasks:tasks.filter(t=>t.projectId===id&&t.status===status)}))})
      return json({items:tasks.filter(t=>t.projectId===id),page:0,size:100,totalElements:2,totalPages:1})
    }
    if(p==='/tasks/31')return json(tasks[0])
    if(p==='/tasks/31/comments')return json([])
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto(options.empty?'/':'/w/7')
  return ()=>calls
}

test('dashboard metrics, task filters, deep links, refresh and themes use real API shapes',async({page})=>{
  const calls=await fixture(page)
  await expect(page.locator('.dashMetric strong')).toHaveText(['3','5','12','2'])
  await expect(page.getByRole('img',{name:'50% hoàn tất'})).toBeVisible()
  await expect(page.locator('.dashWork .workRow')).toHaveCount(5)
  await page.getByRole('button',{name:'Hôm nay',exact:true}).click()
  await expect(page.locator('.dashWork .workRow')).toHaveCount(1)
  await expect(page.locator('.dashWork')).toContainText('Điều chỉnh bố cục mobile')
  await page.getByRole('button',{name:'Quá hạn',exact:true}).click()
  await expect(page.locator('.dashWork .workRow')).toHaveCount(1)
  await page.getByRole('link',{name:'Xem tất cả',exact:false}).click()
  await expect(page).toHaveURL(/\/mine\?filter=late$/)
  await expect(page.getByLabel('Lọc việc của tôi')).toHaveValue('late')
  await page.getByLabel('Tìm việc của tôi').fill('ra soat')
  await expect(page.locator('.myWorkList .workRow')).toHaveCount(1)
  await page.locator('.myWorkList .workRow').click()
  await expect(page).toHaveURL(/\/p\/21\?task=31$/)
  await expect(page.getByRole('dialog',{name:'Công việc #31'})).toBeVisible()
  await expect(page.locator('.taskTitle')).toHaveText('Rà soát thiết kế trang chủ')
  await page.keyboard.press('Escape')
  await page.getByRole('link',{name:'Tổng quan',exact:true}).click()
  const before=calls()
  await page.getByRole('button',{name:'Cập nhật',exact:true}).click()
  await expect.poll(calls).toBeGreaterThan(before)
  await page.getByRole('button',{name:'Đổi giao diện'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await expect(page.locator('.dashMetric strong')).toHaveText(['3','5','12','2'])
})

test('keyboard palette, persistent sidebar and workspace navigation',async({page})=>{
  await fixture(page)
  await expect(page.locator('.dashMetrics')).toBeVisible()
  await page.getByRole('button',{name:'Ghim Đồ án tốt nghiệp',exact:true}).click()
  await expect(page.locator('.sideProject').first()).toContainText('Đồ án tốt nghiệp')
  await page.getByRole('button',{name:'Thu gọn thanh bên'}).click()
  await expect(page.locator('.dashboardShell')).toHaveAttribute('data-collapsed','true')
  await page.reload()
  await expect(page.locator('.dashboardShell')).toHaveAttribute('data-collapsed','true')
  await page.getByRole('button',{name:'Mở rộng thanh bên'}).click()
  await expect(page.getByRole('button',{name:'Bỏ ghim Đồ án tốt nghiệp'})).toHaveAttribute('aria-pressed','true')
  await page.keyboard.press('Control+k')
  const input=page.getByRole('combobox',{name:'Tìm nhanh'})
  await expect(input).toBeFocused()
  await input.fill('khong ton tai')
  await expect(page.getByText('Không tìm thấy kết quả phù hợp.')).toBeVisible()
  await input.fill('do an')
  await expect(page.getByRole('option')).toHaveCount(2)
  await input.press('ArrowDown')
  await expect(page.getByRole('option',{name:/Nhóm Đồ Án/})).toHaveAttribute('aria-selected','true')
  await input.press('Enter')
  await expect(page).toHaveURL(/\/w\/9$/)
  await expect(page.locator('.dashMetric strong')).toHaveText(['0','0','0','0'])
  await expect(page.getByRole('button',{name:'Tạo dự án',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Chuyển không gian làm việc'}).click()
  await page.getByLabel('Tìm không gian').fill('sang tao')
  await page.getByRole('dialog').getByRole('link',{name:/Studio Sáng Tạo/}).click()
  await expect(page).toHaveURL(/\/w\/7$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Tạo dự án',exact:true})).toBeVisible()
  await page.keyboard.press('Control+k')
  await input.fill('tao du an')
  await expect(page.getByRole('option',{name:'Tạo dự án',exact:true})).toHaveAttribute('aria-selected','true')
  await input.press('Enter')
  await expect(page.getByRole('dialog',{name:'Tạo dự án'})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('mobile navigation, no horizontal overflow, loading failure and retry',async({page})=>{
  await page.setViewportSize({width:360,height:800})
  await fixture(page,{error:true})
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button',{name:'Thử lại',exact:true}).click()
  await expect(page.locator('.dashMetric strong')).toHaveText(['3','5','12','2'])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  await page.getByRole('button',{name:'Menu',exact:true}).click()
  await page.getByRole('dialog').getByRole('link',{name:'Việc của tôi',exact:true}).click()
  await expect(page).toHaveURL(/\/mine$/)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  await page.getByRole('button',{name:'Tìm trang và dự án'}).click()
  await page.getByRole('combobox',{name:'Tìm nhanh'}).fill('tong quan')
  await page.getByRole('option',{name:'Tổng quan'}).click()
  await expect(page).toHaveURL(/\/w\/7$/)
})

test('empty account preserves onboarding',async({page})=>{
  await fixture(page,{empty:true})
  await expect(page.getByRole('button',{name:'Tạo không gian',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Tạo không gian',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Tạo không gian'})).toBeVisible()
})

test('glass lens follows hovered and focused items, then returns to the selected route',async({page})=>{
  await fixture(page)
  const lens=page.locator('.sideLens')
  const overview=page.locator('.side').getByRole('link',{name:'Tổng quan',exact:true})
  const mine=page.locator('.side').getByRole('link',{name:'Việc của tôi',exact:true})
  const projects=page.locator('.side').getByRole('link',{name:'Dự án',exact:true})
  await expect(lens).toHaveAttribute('data-target','Tổng quan')
  const initial=await lens.evaluate(el=>el.style.getPropertyValue('--lens-y'))
  await mine.hover()
  await expect(lens).toHaveAttribute('data-target','Việc của tôi')
  expect(await lens.evaluate(el=>el.style.getPropertyValue('--lens-y'))).not.toBe(initial)
  await expect.poll(async()=>{
    const a=await lens.boundingBox(), b=await mine.locator('svg').boundingBox()
    return Math.abs(a.y+a.height/2-b.y-b.height/2)
  }).toBeLessThan(2)
  await page.locator('.dashHeading').hover()
  await expect(lens).toHaveAttribute('data-target','Tổng quan')
  await projects.focus()
  await expect(lens).toHaveAttribute('data-target','Dự án')
  await overview.focus()
  await overview.press('Enter')
  await page.getByRole('button',{name:'Thu gọn thanh bên'}).click()
  await expect(page.locator('.sideCollapse')).toHaveAttribute('aria-expanded','false')
  await expect.poll(async()=>Math.round((await page.locator('.side').boundingBox()).width)).toBe(80)
  await mine.hover()
  await expect(lens).toHaveAttribute('data-target','Việc của tôi')
  await mine.click()
  await expect(page).toHaveURL(/\/mine$/)
  await expect(lens).toHaveAttribute('data-target','Việc của tôi')
})

test('Smooth graphics default, shared preference persists, and expensive filters are opt-in',async({page})=>{
  await fixture(page)
  await expect(page.locator('.dashMetrics')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-glass-quality','smooth')
  await expect(page.locator('.side')).toHaveCSS('backdrop-filter','none')
  await expect(page.locator('.dashMetrics')).toHaveCSS('backdrop-filter','none')
  await expect(page.locator('.app.dashboardShell')).toHaveCSS('transition-property','none')
  // With the old main.tsx the canvas is still mounted but must not be painted.
  expect(await page.locator('.scene').evaluateAll(nodes=>nodes.every(canvas=>canvas.width!==2200))).toBeTruthy()
  await page.locator('.side').getByRole('link',{name:'Tài khoản cá nhân'}).click()
  const control=page.getByLabel('Chất lượng kính')
  await expect(control).toHaveValue('smooth')
  await control.selectOption('detail')
  await expect(page.locator('html')).toHaveAttribute('data-glass-quality','detail')
  await expect(page.locator('.side')).toHaveCSS('backdrop-filter',/blur\(10px\)/)
  await page.reload()
  await expect(control).toHaveValue('detail')
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(page.locator('.side')).toHaveCSS('backdrop-filter','none')
  await control.selectOption('smooth')
  await page.locator('.side').getByRole('link',{name:'Tổng quan',exact:true}).click()
  await expect(page.locator('.dashMetric strong')).toHaveText(['3','5','12','2'])
})

test('responsive toolbar and Aurora theme stay within phone, tablet and desktop viewports',async({page})=>{
  await fixture(page,{timer:true})
  const theme=page.getByRole('button',{name:'Đổi giao diện'})
  await expect(theme).toHaveAttribute('aria-pressed','false')
  await theme.click()
  await expect(theme).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await expect(page.locator('.time-header')).toBeVisible()
  for(const width of [320,360,390,768,1024,1440]){
    await page.setViewportSize({width,height:844})
    const toolbar=page.locator('.dashboardShell .top')
    await expect(toolbar).toBeVisible()
    for(const target of [theme,page.getByRole('button',{name:'Thông báo',exact:true}),page.getByRole('button',{name:'Dừng timer toàn cục'})]){
      await expect(target).toBeVisible()
      const b=await target.boundingBox()
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x+b.width).toBeLessThanOrEqual(width+1)
    }
    const overflow=await toolbar.evaluate(el=>el.scrollWidth-el.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  }
  await page.setViewportSize({width:390,height:844})
  await page.getByRole('button',{name:'Menu',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Điều hướng'})
  await expect(dialog).toBeVisible()
  expect((await dialog.boundingBox()).x).toBeLessThanOrEqual(1)
  await page.keyboard.press('Escape')
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(page.locator('.celestial-orb')).toHaveCSS('transition-duration','0s')
  await theme.click()
  await expect(theme).toHaveAttribute('aria-pressed','false')
})
