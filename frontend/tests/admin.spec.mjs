import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readCode } from '../scripts/mailpit.mjs'

const email = process.env.TASKFLOW_ADMIN_TEST_EMAIL
const password = process.env.TASKFLOW_ADMIN_TEST_PASSWORD
test.skip(!email || !password, 'Provide credentials for an existing System Admin on the local development DB.')

const button = (page, name) => page.getByRole('button', { name, exact: true })
async function login(page, email, password) {
  await page.goto('/')
  await page.getByRole('button',{name:'Dây kéo đèn'}).press('Enter')
  await page.locator('[name=email]').fill(email)
  await page.locator('[name=password]').fill(password)
  await button(page, 'Đăng nhập').click()
  await expect(page.getByRole('button', { name: 'Tạo không gian', exact: true })).toBeVisible()
}
test('System Admin: dashboard, account actions, audit and normal-user route guard', async ({ page, browser }) => {
  const visitor = await browser.newPage({ baseURL: 'http://localhost:5173', viewport: { width: 390, height: 844 } })
  const guestEmail = randomUUID() + '@example.com'
  const guestPassword = 'Test!' + randomUUID()
  try {
    const headers={'X-TaskFlow-CSRF':'1'}
    expect((await page.request.post('/api/v1/auth/registration-code',{headers,data:{email:guestEmail}})).status()).toBe(204)
    const response = await page.request.post('/api/v1/auth/register', {headers, data: { email: guestEmail, password: guestPassword, fullName: 'Admin UI QA',code:await readCode(guestEmail) } })
    expect(response.status()).toBe(201)
    await login(page, email, password)
    await page.getByRole('link', { name: 'Quản trị hệ thống', exact: true }).click()
    await expect(page.getByText('Tổng tài khoản', { exact: true })).toBeVisible()
    if (process.env.TASKFLOW_ADMIN_SCREENSHOT) await page.screenshot({ path: process.env.TASKFLOW_ADMIN_SCREENSHOT + '-overview.png', fullPage: true })
    await page.getByRole('link', { name: 'Tài khoản', exact: true }).click()
    await page.getByLabel('Tìm kiếm quản trị').fill(guestEmail)
    const row = page.getByRole('row').filter({ hasText: guestEmail })
    await expect(row).toHaveCount(1)
    await expect(row.getByText('Hoạt động', { exact: true })).toBeVisible()
    if (process.env.TASKFLOW_ADMIN_SCREENSHOT) await page.screenshot({ path: process.env.TASKFLOW_ADMIN_SCREENSHOT + '-users.png', fullPage: true })
    for (const [action, status] of [['Khóa tài khoản', 'Đã khóa'], ['Mở khóa tài khoản', 'Hoạt động']]) {
      await row.getByRole('button', { name: 'Chi tiết' }).click()
      await button(page, action).click()
      const dialog = page.getByRole('dialog')
      await dialog.locator('textarea').fill('Kiểm thử giao diện quản trị')
      await button(page, 'Xác nhận ' + action.toLowerCase()).click()
      await expect(dialog).toHaveCount(0)
      await expect(row.getByText(status, { exact: true })).toBeVisible()
    }
    await page.getByRole('link', { name: 'Nhật ký quản trị', exact: true }).click()
    await page.getByLabel('Tìm kiếm quản trị').fill(guestEmail)
    await expect(page.getByText('Kiểm thử giao diện quản trị', { exact: true })).toHaveCount(2)
    await page.getByRole('link', { name: 'Trạng thái hệ thống', exact: true }).click()
    await expect(page.getByText('UP', { exact: true })).toHaveCount(2)
    await login(visitor, guestEmail, guestPassword)
    await expect(visitor.getByRole('link', { name: 'Quản trị hệ thống', exact: true })).toHaveCount(0)
    await visitor.goto('/admin')
    await expect(visitor.getByText('Không có quyền quản trị hệ thống')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin')
    await expect(page.getByText('Tổng tài khoản', { exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  } finally {
    await visitor.close()
  }
})
