import { test, expect } from '@playwright/test'

test('auth remains usable in Smooth, Detail, and reduced-motion modes', async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem('tf-theme','dark'))
  await page.route('**/api/v1/**', async r => {
    const path=new URL(r.request().url()).pathname
    if(path.endsWith('/auth/refresh')) return r.fulfill({status:401,json:{detail:'Unauthorized'}})
    if(path.endsWith('/auth/options')) return r.fulfill({json:{emailRegistrationEnabled:true,passwordResetEnabled:true,googleClientId:''}})
    return r.fulfill({status:404,json:{detail:'Not found'}})
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-glass-quality','smooth')
  await page.getByRole('button',{name:'Dây kéo đèn'}).press('Enter')
  await expect(page.getByRole('heading',{name:'Đăng nhập TaskFlow'})).toBeVisible()
  await expect(page.locator('.authOptics')).toHaveCount(0)
  await page.locator('[name=email]').fill('demo@example.test')
  await page.getByRole('button',{name:'Đổi chất lượng hiệu ứng'}).click()
  await expect(page.locator('#tf-glass-panel feDisplacementMap')).toHaveCount(1)
  await expect(page.locator('#tf-glass-field')).toHaveCount(0)
  await expect(page.locator('[name=email]')).toHaveValue('demo@example.test')
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(page.locator('.authOptics')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-glass-quality','detail')
  await page.getByRole('button',{name:'Dây kéo đèn'}).press('Enter')
  await expect(page.locator('.authOptics')).toHaveCount(0)
  await page.getByRole('button',{name:'Đổi chất lượng hiệu ứng'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-glass-quality','smooth')
})
