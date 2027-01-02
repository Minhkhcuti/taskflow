import {test,expect} from '@playwright/test'

test('celestial theme updates state and storage in both directions', async({page})=>{
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if(path.endsWith('/auth/options'))return route.fulfill({json:{emailRegistrationEnabled:false,passwordResetEnabled:false,googleClientId:''}})
    return route.fulfill({status:401,json:{detail:'Unauthorized'}})
  })
  await page.goto('/')
  const switcher=page.getByRole('button',{name:'Đổi giao diện'})
  await expect(switcher).toBeVisible()
  const initial=await switcher.getAttribute('aria-pressed')
  await switcher.click()
  const next=initial==='true'?'false':'true'
  await expect(switcher).toHaveAttribute('aria-pressed',next)
  await expect(page.locator('html')).toHaveAttribute('data-theme',next==='true'?'dark':'light')
  await expect(page.locator('html')).not.toHaveAttribute('data-tf-theme-motion',/native|fallback/)
  expect(await page.evaluate(()=>localStorage.getItem('tf-theme'))).toBe(next==='true'?'dark':'light')
  await switcher.click()
  await expect(switcher).toHaveAttribute('aria-pressed',initial)
  await expect(page.locator('html')).not.toHaveAttribute('data-tf-theme-motion',/native|fallback/)
  await page.emulateMedia({reducedMotion:'reduce'})
  await switcher.click()
  await expect(switcher).toHaveAttribute('aria-pressed',next)
  await expect(page.locator('html')).not.toHaveAttribute('data-tf-theme-motion',/native|fallback/)
})
