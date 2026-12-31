// Explicit opt-in. Writes to the local development API only, without database access.
import { randomBytes } from 'node:crypto'
import { readCode } from './mailpit.mjs'
if (!process.argv.includes('--create')) {
  console.log('Chỉ dùng với database phát triển. Chạy npm run demo -- --create để tạo dữ liệu mới.')
  process.exit(0)
}
const root = 'http://127.0.0.1:8080/api/v1'
async function call(path, body, token) {
  const res = await fetch(root + path, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      'X-TaskFlow-CSRF': '1',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw Error(path + ' ' + res.status + ' ' + (await res.text()))
  return res.status===204?undefined:res.json()
}
const key = randomBytes(5).toString('hex')
const people = []
for (const [i, fullName] of [
  'Nguyễn Anh Tú',
  'Mai Hà Linh',
  'Lê Minh An',
  'Hoàng Bảo Vy',
  'Trần Tùng Dương',
].entries()) {
  const email = 'studio-' + key + '-' + i + '@example.com',
    password = randomBytes(20).toString('hex')
  await call('/auth/registration-code', {email})
  await call('/auth/register', {fullName,email,password,code:await readCode(email)})
  if (i === 0) console.log('Email: ' + email + '\nMật khẩu: ' + password)
  const { accessToken: token } = await call('/auth/login', { email, password })
  const { id } = await call('/users/me', undefined, token)
  people.push({ email, id, token })
}
const post = (p, b) => call(p, b, people[0].token)
const w =
  '/workspaces/' +
  (
    await post('/workspaces', {
      name: 'Studio Mây',
      description: 'Không gian thử nghiệm cho nhóm thiết kế và phát triển.',
    })
  ).id
for (const m of people.slice(1)) {
  const invitation = await post(w + '/invitations', { email: m.email })
  await call('/invitations/' + invitation.id + '/accept', {}, m.token)
}
const when = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('sv-SE')
}
const project = async (name, description) =>
  '/projects/' + (await post(w + '/projects', { name, description })).id
const p = await project(
  'Ra mắt ứng dụng',
  'Phối hợp thiết kế, kỹ thuật và nội dung cho phiên bản đầu tiên.',
)
for (const m of people.slice(1)) await post(p + '/members', { userId: m.id })
const items = [
  ['Khảo sát người dùng mới', 'BACKLOG', 'MEDIUM', 1, 7],
  ['Phác thảo thư viện biểu tượng', 'BACKLOG', 'LOW', 2, 9],
  ['Hoàn thiện luồng đăng ký', 'TODO', 'HIGH', 0, 2],
  ['Viết nội dung trang giới thiệu', 'TODO', 'MEDIUM', 3, 4],
  ['Chuẩn bị bộ ảnh sản phẩm', 'TODO', 'LOW', 4, 6],
  ['Thiết kế màn hình tổng quan', 'IN_PROGRESS', 'URGENT', 0, -2],
  ['Kết nối API tìm kiếm', 'IN_PROGRESS', 'HIGH', 2, 1],
  ['Tinh chỉnh giao diện di động', 'IN_PROGRESS', 'MEDIUM', 1, 3],
  ['Kiểm thử phân quyền', 'IN_REVIEW', 'HIGH', 4, 2],
  ['Rà soát bảng màu và độ tương phản', 'IN_REVIEW', 'MEDIUM', 3, 5],
  ['Chốt bộ nhận diện', 'DONE', 'MEDIUM', 1, -4],
  ['Tổng hợp yêu cầu nghiệp vụ', 'DONE', 'LOW', 0, -3],
  ['Dựng khung điều hướng', 'DONE', 'HIGH', 2, -2],
]
for (const [title, status, priority, index, days] of items) {
  const t = await post(p + '/tasks', {
    title,
    status,
    priority,
    assigneeId: people[index].id,
    startDate: when(days - 5),
    dueDate: when(days),
    description: title.includes('tổng quan')
      ? 'Kiểm tra thiết kế cho màn hình rộng 390, 768 và 1440 px.'
      : null,
  })
  if (title.includes('tổng quan'))
    await call(
      '/tasks/' + t.id + '/comments',
      { content: 'Mình đã gửi bản phác thảo. Nhờ bạn kiểm tra trên điện thoại nhé.' },
      people[1].token,
    )
}
for (const [name, description, first, last] of [
  [
    'Website thương hiệu',
    'Cập nhật trang chủ và hồ sơ năng lực.',
    'Sắp xếp ảnh dự án',
    'Chọn kiểu chữ',
  ],
  [
    'Kế hoạch nội dung',
    'Lên lịch nội dung cho các kênh truyền thông.',
    'Đặt lịch đăng bài',
    'Chọn chủ đề tháng này',
  ],
]) {
  const url = await project(name, description)
  await post(url + '/tasks', {
    title: first,
    status: 'TODO',
    priority: 'HIGH',
    assigneeId: people[0].id,
    dueDate: when(4),
  })
  await post(url + '/tasks', { title: last, status: 'DONE', priority: 'LOW' })
}
console.log('Đã tạo Studio Mây. Đăng nhập ở http://localhost:5173 bằng tài khoản trên.')
