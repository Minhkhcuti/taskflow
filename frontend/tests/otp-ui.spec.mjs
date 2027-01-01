import { test, expect } from '@playwright/test'

const digit = (page, n) => page.getByLabel(`Chữ số ${n} trên 6`, { exact: true })
const action = page => page.getByRole('button', { name: 'Xác thực và tạo tài khoản', exact: true })
const values = page => page.getByTestId('otp-cells').locator('input').evaluateAll(nodes => nodes.map(n => n.value))
async function paste(page, index, value) {
  await digit(page, index).evaluate((el,text) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain',text)
    el.dispatchEvent(new ClipboardEvent('paste', {bubbles:true,cancelable:true,clipboardData}))
  },value)
}
async function registration(page) {
  await page.getByRole('button', {name:'Đăng ký',exact:true}).click()
  await page.locator('[name=fullName]').fill('Nguyễn Minh Hoàng')
  await page.locator('[name=email]').fill('otp-ui@example.com')
  await page.locator('[name=password]').fill('Example-Password-123')
  await page.locator('[name=confirm]').fill('Example-Password-123')
  await page.getByRole('button', {name:'Gửi mã xác thực'}).click()
  await expect(page.getByRole('heading',{name:'Kiểm tra email'})).toBeVisible()
}
test('OTP starts empty, accepts only digits, supports keyboard and paste, resends cleanly',async({page})=>{
  let submitted, requests=0
  await page.clock.install()
  // Mock only auth API, no real emails or database writes.
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/options')) return route.fulfill({json:{emailRegistrationEnabled:true,googleClientId:''}})
    if (path.endsWith('/auth/refresh')) return route.fulfill({status:401,json:{detail:'Unauthorized'}})
    if (path.endsWith('/auth/registration-code')) {requests++;return route.fulfill({status:204})}
    if (path.endsWith('/auth/register')) {
      submitted=route.request().postDataJSON()
      return route.fulfill({status:400,json:{detail:'Invalid or expired verification code'}})
    }
    return route.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Dây kéo đèn'}).press('Enter')
  await registration(page)
  await expect.poll(()=>values(page)).toEqual(['','','','','',''])
  await expect(digit(page,1)).toBeFocused()
  await expect(action(page)).toBeDisabled()
  await digit(page,1).fill('Nguyễn')
  await expect(digit(page,1)).toHaveValue('')
  await digit(page,1).press('0')
  await expect(digit(page,2)).toBeFocused()
  await digit(page,2).press('7')
  await expect(digit(page,3)).toBeFocused()
  await digit(page,3).press('Backspace')
  await expect(digit(page,2)).toBeFocused()
  await expect(digit(page,2)).toHaveValue('')
  await digit(page,2).press('ArrowLeft')
  await expect(digit(page,1)).toBeFocused()
  await digit(page,1).press('ArrowRight')
  await expect(digit(page,2)).toBeFocused()
  await paste(page,2,'012 345')
  await expect.poll(()=>values(page)).toEqual(['0','1','2','3','4','5'])
  await expect(action(page)).toBeEnabled()
  await action(page).click()
  await expect.poll(()=>submitted?.code).toBe('012345')
  await expect.poll(()=>submitted?.fullName).toBe('Nguyễn Minh Hoàng')
  await expect(page.getByText('Mã xác thực không đúng, hết hạn hoặc đã hết lượt thử.')).toBeVisible()
  await page.clock.fastForward(61_000)
  await page.getByRole('button',{name:'Gửi lại mã',exact:true}).click()
  await expect.poll(()=>requests).toBe(2)
  await expect.poll(()=>values(page)).toEqual(['','','','','',''])
  await expect(action(page)).toBeDisabled()
  // Mobile layout: all six cells fit, with no document overflow.
  await page.setViewportSize({width:320,height:700})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
  // Return to registration and repeat; no old OTP or previous fullname retained.
  await page.getByRole('button',{name:'Đổi email'}).click()
  await expect(page.locator('[name=fullName]')).toHaveValue('')
  await page.locator('[name=fullName]').fill('Người dùng mới')
  await page.locator('[name=email]').fill('another@example.com')
  await page.locator('[name=password]').fill('Example-Password-123')
  await page.locator('[name=confirm]').fill('Example-Password-123')
  await page.getByRole('button',{name:'Gửi mã xác thực'}).click()
  await expect.poll(()=>values(page)).toEqual(['','','','','',''])
})
