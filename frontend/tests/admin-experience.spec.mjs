import {test,expect} from '@playwright/test'
const owner={id:1,fullName:'Thế Tú Nguyễn',email:'admin@example.test',systemRole:'ADMIN'}
const stats={users:64,enabledUsers:48,admins:1,newUsers:12,workspaces:20,activeWorkspaces:16,projects:13,tasks:13,completedTasks:4,activeSessions:61}
const now='2027-01-01T10:00:00Z'
async function fixture(page,role='ADMIN'){
  const requests=[]
  await page.addInitScript(()=>{localStorage.setItem('tf-theme','dark');localStorage.setItem('tf-sidebar','expanded')})
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.replace('/api/v1',''),json=value=>route.fulfill({json:value})
    if(path==='/auth/refresh')return json({accessToken:'mock'})
    if(path==='/users/me')return json({...owner,systemRole:role})
    if(path.startsWith('/admin/'))requests.push(path)
    if(path.startsWith('/admin/exports/')){requests.push({path,params:Object.fromEntries(url.searchParams)});return route.fulfill({status:200,contentType:'application/octet-stream',body:'sample-export'})}
    if(path==='/admin/overview')return json(stats)
    if(path==='/admin/analytics'){
      const days=Number(url.searchParams.get('days'))
      return json(Array.from({length:days},(_,i)=>({date:new Date(Date.UTC(2027,0,1-days+1+i)).toISOString().slice(0,10),users:i%7,workspaces:i%3,projects:i%4,tasks:i%5})))
    }
    if(path==='/admin/health')return json({backend:'UP',database:'UP',schemaVersion:'14'})
    if(['/admin/users','/admin/projects','/admin/workspaces','/admin/audit'].includes(path))return json({items: path.endsWith('/audit')?[{id:1,actor:'admin@example.test',target:'a@example.test',action:'LOCK_USER',previousValue:'ACTIVE',newValue:'LOCKED',reason:'Kiểm thử',createdAt:now}]:[],page:0,size:20,totalElements:1,totalPages:1})
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/admin')
  return requests
}
test('shared glass rail, lens, collapse, dark/light, chart data and range changes',async({page})=>{
  await fixture(page)
  await expect(page.locator('.adminApp.dashboardShell')).toBeVisible()
  await expect(page.locator('.adminApp .sideLens')).toHaveAttribute('data-visible','true')
  await page.getByRole('link',{name:'Dự án',exact:true}).hover()
  await expect(page.locator('.sideLens')).toHaveAttribute('data-target','Dự án')
  await page.getByRole('button',{name:'Thu gọn thanh bên'}).click()
  await expect(page.locator('.adminApp')).toHaveAttribute('data-collapsed','true')
  await expect(page.getByRole('link',{name:'Nhật ký quản trị',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Mở rộng thanh bên'}).click()
  const distribution=page.getByRole('group',{name:'Phân bố theo đối tượng'})
  await distribution.getByRole('button',{name:'Công việc',exact:true}).click()
  await expect(page.locator('.adminDonutCenter strong')).toHaveText('13')
  await expect(page.locator('.adminRingActive')).toHaveAttribute('stroke-dasharray',/30\.76/)
  await page.locator('.adminDonutLegend').getByRole('button',{name:/Hoàn thành 4/}).click()
  await expect(page.locator('.adminDonutCenter strong')).toHaveText('4')
  const metric=page.getByRole('group',{name:'Chỉ số theo thời gian'})
  await expect(page.locator('.adminBar')).toHaveCount(30)
  await metric.getByRole('button',{name:'Dự án'}).click()
  await expect(page.locator('.adminChartTotal')).toContainText('Dự án mới')
  await page.getByRole('button',{name:'7 ngày',exact:true}).click()
  await expect(page.locator('.adminBar')).toHaveCount(7)
  await page.locator('.adminBar').first().click()
  await expect(page.locator('.adminChartReadout')).toContainText('26/12')
  await page.getByRole('button',{name:'90 ngày',exact:true}).click()
  await expect(page.locator('.adminBar')).toHaveCount(13)
  await expect(page.locator('.adminTable')).toContainText('17:00')
  if(process.env.ADMIN_EXPERIENCE_SCREENSHOT){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:process.env.ADMIN_EXPERIENCE_SCREENSHOT+'-dark.png'})}
  await page.getByRole('button',{name:'Đổi giao diện'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','light')
  if(process.env.ADMIN_EXPERIENCE_SCREENSHOT){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:process.env.ADMIN_EXPERIENCE_SCREENSHOT+'-light.png'})}
  await page.getByRole('link',{name:'Trạng thái hệ thống',exact:true}).click()
  await expect(page.getByText('UP',{exact:true})).toHaveCount(2)
})
test('mobile and tablet menu, chart layout',async({page})=>{
  await fixture(page)
  for(const width of [950,390]){
    await page.setViewportSize({width,height:844})
    await page.getByRole('button',{name:'Menu quản trị'}).click()
    const modal=page.getByRole('dialog',{name:'Điều hướng quản trị'})
    await modal.getByRole('link',{name:'Tài khoản',exact:true}).click()
    await expect(modal).toHaveCount(0)
    await expect(page.getByRole('heading',{name:'Tài khoản',exact:true})).toBeVisible()
    await page.getByRole('button',{name:'Menu quản trị'}).click()
    await modal.getByRole('link',{name:'Tổng quan',exact:true}).click()
    await expect(page.locator('.adminBars')).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy()
  }
  if(process.env.ADMIN_EXPERIENCE_SCREENSHOT)await page.screenshot({path:process.env.ADMIN_EXPERIENCE_SCREENSHOT+'-mobile.png',fullPage:true})
})
test('normal account does not request admin data',async({page})=>{
  const requests=await fixture(page,'USER')
  await expect(page.getByText('Không có quyền quản trị hệ thống')).toBeVisible()
  expect(requests).toEqual([])
})

test('admin export in all sections and preserves search, filter, chart range',async({page})=>{
  const requests=await fixture(page)
  async function download(label,kind,format='xlsx'){
    await page.getByRole('button',{name:label,exact:true}).click()
    const dialog=page.getByRole('dialog')
    await dialog.getByLabel('Định dạng').selectOption(format)
    const event=page.waitForEvent('download')
    await dialog.getByRole('button',{name:'Tải '+format.toUpperCase()}).click()
    expect((await event).suggestedFilename()).toBe('taskflow-admin-'+kind+'.'+format)
    await expect(dialog).toHaveCount(0)
  }
  await download('Xuất tổng quan hệ thống','overview')
  await page.getByRole('button',{name:'7 ngày',exact:true}).click()
  await download('Xuất hoạt động theo thời gian','analytics','csv')
  expect(requests.find(x=>x?.path==='/admin/exports/analytics').params.days).toBe('7')
  for(const [section,label,kind] of [
    ['Tài khoản','Xuất danh sách tài khoản','users'],
    ['Không gian làm việc','Xuất danh sách không gian làm việc','workspaces'],
    ['Dự án','Xuất danh sách dự án','projects'],
    ['Nhật ký quản trị','Xuất nhật ký quản trị','audit'],
    ['Trạng thái hệ thống','Xuất trạng thái hệ thống','health']
  ]){
    await page.getByRole('link',{name:section,exact:true}).click()
    if(kind==='users'){
      await page.getByRole('textbox',{name:'Tìm kiếm quản trị'}).fill('Nguyễn')
      await page.getByLabel('Lọc',{exact:true}).selectOption('ADMIN')
    }
    await download(label,kind)
  }
  const user=requests.find(x=>x?.path==='/admin/exports/users')
  expect(user.params).toMatchObject({q:'Nguyễn',filter:'ADMIN',format:'xlsx'})
})
