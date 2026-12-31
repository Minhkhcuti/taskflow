import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readCode } from '../scripts/mailpit.mjs'

// Run only against a local development database. Each run registers fresh accounts.
function button(page, name) {
  return page.getByRole('button', { name, exact: true })
}
async function signup(page, fullName) {
  const email = randomUUID() + '@example.com',
    password = 'Test!' + randomUUID()
  await page.goto('/')
  await page.getByRole('button',{name:'Dây kéo đèn'}).click()
  await button(page, 'Đăng ký').click()
  for (const [key, value] of Object.entries({ fullName, email, password, confirm: password }))
    await page.locator('[name="' + key + '"]').fill(value)
  await button(page, 'Gửi mã xác thực').click()
  await page.getByLabel('Chữ số 1 trên 6', { exact: true }).fill(await readCode(email))
  await button(page, 'Xác thực và tạo tài khoản').click()
  await expect(button(page, 'Tạo không gian')).toBeVisible()
  return email
}
async function create(page, kind, name) {
  await button(page, 'Tạo ' + kind).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[name=name]').fill(name)
  await dialog.locator('[type=submit]').click()
  await expect(dialog).toHaveCount(0)
}
test('Đăng ký, duy trì phiên, giao việc, kéo thả, bình luận và xóa', async ({ page }) => {
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400 && !r.url().endsWith('/auth/refresh'))
      failures.push(r.status() + ' ' + r.url())
  })
  await signup(page, 'QA Owner')
  await create(page, 'không gian', 'QA Studio')
  await create(page, 'dự án', 'QA Project')
  await page.reload()
  await button(page, 'Thêm vào Cần làm').click()
  await page.locator('[name=title]').fill('Kiểm tra đăng ký')
  await button(page, 'Tạo công việc').click()
  const card = button(page, 'Mở Kiểm tra đăng ký')
  await card.click()
  const assigned = page.getByRole('combobox', { name: 'Giao cho' })
  await assigned.selectOption({ label: 'QA Owner' })
  await button(page, 'Lưu phân công').click()
  await expect(button(page, 'Lưu phân công')).toHaveCount(0)
  const state = page.getByLabel('Trạng thái nhanh')
  await state.selectOption('IN_PROGRESS')
  await expect(state).toBeEnabled()
  await expect(state).toHaveValue('IN_PROGRESS')
  await page.getByLabel('Nội dung bình luận').fill('Đã thử trên điện thoại.')
  await button(page, 'Gửi').click()
  await expect(page.getByText('Đã thử trên điện thoại.', { exact: true })).toBeVisible()
  await button(page, 'Đóng').click()
  const done = page.locator('[data-status=DONE]')
  await card.dragTo(done, { targetPosition: { x: 80, y: 110 }, steps: 12 })
  await expect(done.getByText('Kiểm tra đăng ký')).toBeVisible()
  await button(page, 'Danh sách').click()
  await page.getByText('Kiểm tra đăng ký', { exact: true }).click()
  await button(page, 'Xóa công việc').click()
  await button(page, 'Xác nhận').click()
  await expect(page.getByText('Không có công việc phù hợp')).toBeVisible()
  expect(failures).toEqual([])
})
test('Lời mời, thành viên dự án, phân quyền và giao diện di động', async ({ page, browser }) => {
  const guest = await browser.newPage({
    baseURL: 'http://localhost:5173',
    viewport: { width: 390, height: 844 },
  })
  try {
    const email = await signup(guest, 'Người nhận')
    await signup(page, 'Người mời')
    await create(page, 'không gian', 'QA Group')
    await page.getByRole('link', { name: 'Thành viên', exact: true }).click()
    await page.getByLabel('Email').fill(email)
    await button(page, 'Gửi lời mời').click()
    await expect(page.getByText('Đã gửi lời mời', { exact: true })).toBeVisible()
    await guest.reload()
    await guest.getByRole('link', { name: 'Xem lời mời' }).click()
    await button(guest, 'Tham gia').click()
    await expect(guest.getByText('Đã tham gia', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Tổng quan', exact: true }).click()
    await create(page, 'dự án', 'QA Mobile')
    await page.getByRole('link', { name: 'Cài đặt dự án' }).click()
    await page.getByLabel('Thành viên không gian').selectOption({ label: 'Người nhận' })
    await button(page, 'Thêm vào dự án').click()
    await expect(button(page, 'Gỡ Người nhận')).toBeVisible()
    await guest.goto('/')
    await guest.locator('.projectCard').filter({ hasText: 'QA Mobile' }).click()
    await button(guest, 'Thêm vào Cần làm').click()
    await expect(guest.locator('[name=assigneeId]')).toHaveCount(0)
    await guest.locator('[name=title]').fill('Kiểm tra quyền')
    await button(guest, 'Tạo công việc').click()
    await button(guest, 'Mở Kiểm tra quyền').click()
    await expect(button(guest, 'Sửa')).toBeVisible()
    await expect(button(guest, 'Xóa công việc')).toHaveCount(0)
    await expect(guest.getByRole('combobox', { name: 'Giao cho' })).toHaveCount(0)
    expect(
      await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy()
  } finally {
    await guest.close()
  }
})

test('Xung đột phiên bản giữ nguyên bản nháp và không ghi đè thay đổi', async ({
  page,
  context,
}) => {
  await signup(page, 'QA Writer')
  await create(page, 'không gian', 'QA Writers')
  await create(page, 'dự án', 'QA Conflict')
  await button(page, 'Thêm vào Cần làm').click()
  await page.locator('[name=title]').fill('Bản đầu')
  await button(page, 'Tạo công việc').click()
  await button(page, 'Mở Bản đầu').click()
  await button(page, 'Sửa').click()
  await page.locator('[name=title]').fill('Bản nháp cũ')
  // The second tab loads the same task via the shareable URL.
  const other = await context.newPage()
  await other.goto(page.url())
  await button(other, 'Sửa').click()
  await other.locator('[name=title]').fill('Bản cập nhật mới')
  await button(other, 'Lưu thay đổi').click()
  await expect(other.locator('.taskTitle')).toHaveText('Bản cập nhật mới')
  await other.close()
  const response = page.waitForResponse(
    (r) => r.url().includes('/tasks/') && r.request().method() === 'PUT',
  )
  await button(page, 'Lưu thay đổi').click()
  expect((await response).status()).toBe(409)
  await expect(page.locator('[name=title]')).toHaveValue('Bản nháp cũ')
  await button(page, 'Xem bản mới').click()
  await expect(page.locator('.taskTitle')).toHaveText('Bản cập nhật mới')
})
