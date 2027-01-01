import { QueryClient, useQuery } from '@tanstack/react-query'
import type { Me } from './model'

export const cache = new QueryClient({
  defaultOptions: { queries: { staleTime: 20_000, retry: false } },
})
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
const fallback: Record<number, string> = {
  400: 'Dữ liệu chưa hợp lệ.',
  401: 'Phiên đã hết hạn. Hãy đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu.',
  409: 'Dữ liệu đã thay đổi. Hãy tải lại trước khi thử tiếp.',
  413: 'Tệp vượt quá dung lượng cho phép.',
  429: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.',
}
const vi: Record<string, string> = {
  'Document not found':'Không tìm thấy tài liệu.',
  'Document changed; reload before saving':'Tài liệu đã thay đổi trên máy chủ. Tải bản mới hoặc xuất bản nháp trước.',
  'Document limit reached':'Dự án đã đạt giới hạn 200 tài liệu.',
  'Invalid document title':'Tên tài liệu không hợp lệ.',
  'Invalid document content':'Nội dung tài liệu không hợp lệ hoặc vượt giới hạn.',
  'Document preview unavailable':'Không thể xem trước tệp này. Bạn vẫn có thể tải xuống.',
  'Export size limit exceeded':'Dữ liệu vượt giới hạn xuất. Hãy chọn dự án, lọc công việc hoặc bỏ tệp đính kèm.',
  'Exports are busy':'Hệ thống đang xử lý gói dữ liệu khác. Thử lại sau.',
  'Invalid export filters':'Bộ lọc xuất dữ liệu chưa hợp lệ.',
  'Task recovery window expired':'Công việc đã hết hạn khôi phục.',
  'Trashed task not found':'Công việc không còn trong thùng rác.',
  'Stop active timers before deleting task':'Dừng tất cả timer của công việc trước khi xóa.',
  'Permanent deletion requires confirmation':'Cần xác nhận xóa vĩnh viễn.',
  'Invalid trash page':'Bộ lọc thùng rác không hợp lệ.',
  'Recurring rule not found':'Lịch định kỳ không còn khả dụng.',
  'Recurring rule limit reached':'Dự án đã có tối đa 30 lịch định kỳ.',
  'Recurring assignee must be an active project member':'Chọn thành viên đang hoạt động trong dự án.',
  'Invalid recurrence schedule':'Ngày hoặc giờ chạy không hợp lệ.',

  'Custom field not found':'Trường không còn khả dụng.',
  'Custom field limit reached':'Dự án đã có tối đa 20 trường.',
  'Custom field name already exists':'Tên trường đã tồn tại.',
  'Invalid custom field options':'Nhập 2–20 lựa chọn khác nhau, tối đa 60 ký tự mỗi lựa chọn.',
  'Invalid custom field value':'Giá trị không phù hợp với kiểu dữ liệu của trường.',
  'Template limit reached':'Workspace đã có tối đa 30 mẫu.',
  'Template source too large':'Mẫu hỗ trợ tối đa 100 việc và 1.000 việc con.',
  'Template name already exists':'Tên mẫu đã tồn tại.',
  'Project template not found':'Mẫu không còn khả dụng.',

  'Automation rule not found':'Quy tắc không còn khả dụng.',
  'Invalid automation action':'Hành động chưa hợp lệ.',
  'Automation target must be an active project member':'Chọn thành viên đang hoạt động trong dự án.',
  'Automation rule limit reached':'Dự án đã có tối đa 30 quy tắc.',
  'Task is blocked by unfinished dependencies':'Công việc đang bị chặn. Hãy hoàn thành việc tiên quyết trước.',
  'A task cannot depend on itself':'Công việc không thể phụ thuộc vào chính nó.',
  'Dependency would create a cycle':'Liên kết này tạo vòng lặp phụ thuộc.',
  'Dependency task not found':'Không tìm thấy công việc trong dự án.',
  'Dependency limit reached':'Đã đạt giới hạn số liên kết phụ thuộc.',
  'Milestone not found':'Cột mốc không còn khả dụng.',
  'Invalid milestone data':'Thông tin cột mốc chưa hợp lệ.',
  'Milestone limit reached':'Dự án đã có tối đa 100 cột mốc.',

  'A timer is already running':'Bạn đã có một timer đang chạy.',
  'Time entry overlaps another session':'Khoảng thời gian bị trùng với phiên khác của bạn.',
  'Manual time must be in the past and last at most 24 hours':'Chọn khoảng thời gian trong quá khứ, tối đa 24 giờ.',
  'Time entry not found':'Phiên thời gian không còn khả dụng.',
  'Stop the timer before editing':'Dừng timer trước khi chỉnh sửa.',
  'Time report dates must span 1 to 90 days and end no later than today':'Chọn 1–90 ngày, không vượt quá hôm nay.',
  'Estimate must be between 0 and 60000 minutes':'Ước tính phải từ 0 đến 60.000 phút.',
  'Time note is too long':'Ghi chú tối đa 240 ký tự.',
  'Start and end times are required':'Nhập thời gian bắt đầu và kết thúc.',
  'Invalid timesheet filters':'Bộ lọc timesheet chưa hợp lệ.',

  'Project label limit reached':'Dự án đã có tối đa 50 nhãn.',
  'Task label limit reached':'Công việc đã có tối đa 12 nhãn.',
  'Subtask limit reached':'Công việc đã có tối đa 100 việc con.',
  'Label name already exists':'Tên nhãn đã tồn tại trong dự án.',
  'Label not found':'Nhãn không còn khả dụng.',
  'Subtask not found':'Công việc con không còn khả dụng.',
  'Unsupported or invalid file': 'Định dạng tệp không được hỗ trợ hoặc nội dung không hợp lệ.',
  'Attachment storage limit reached': 'Đã đạt giới hạn số tệp hoặc dung lượng lưu trữ.',
  'Attachment not found': 'Tệp không còn khả dụng.',
  'Invalid or expired password reset token': 'Phiên khôi phục đã hết hiệu lực. Vui lòng yêu cầu mã mới.',
  'Invalid or expired password reset code': 'Mã đặt lại mật khẩu không đúng, hết hạn hoặc đã hết lượt thử.',
  'New password must be different': 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  'Too many authentication requests': 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau.',
  'Invalid or expired verification code': 'Mã xác thực không đúng, hết hạn hoặc đã hết lượt thử.',
  'Wait before requesting another code': 'Vui lòng đợi ít nhất 60 giây rồi gửi lại mã.',
  'Too many verification emails': 'Đã đạt giới hạn gửi mã trong một giờ.',
  'Email verification is not configured': 'Máy chủ chưa cấu hình gửi email.',
  'Could not send verification email': 'Không gửi được email. Hãy thử lại sau.',
  'Confirm existing TaskFlow password to link Google': 'Email đã có tài khoản. Xác nhận mật khẩu TaskFlow để liên kết.',
  'Incorrect linking password': 'Mật khẩu TaskFlow không đúng.',
  'Invalid Google credential or challenge': 'Phiên xác thực Google không hợp lệ hoặc hết hạn. Hãy thử lại.',
  'Use a Gmail or Google Workspace account': 'Vui lòng dùng tài khoản Gmail hoặc Google Workspace.',

  'Email is already registered': 'Email đã được đăng ký. Bạn có thể dùng email này để đăng nhập.',
  'A pending invitation already exists': 'Bạn đã gửi lời mời cho người này.',
  'Account is already a project member': 'Người này đã tham gia dự án.',
  'Account is already a workspace member': 'Người này đã tham gia không gian.',
  'Board changed; reload and retry':
    'Bảng vừa thay đổi. Dữ liệu đang được cập nhật, hãy kéo lại thẻ.',
  'Task version changed; reload and retry': 'Có người vừa cập nhật công việc này.',
  'Resource version changed; reload and retry': 'Dữ liệu đã được cập nhật ở nơi khác.',
  'Current password is incorrect': 'Mật khẩu hiện tại chưa đúng.',
  'Invalid task schedule': 'Hạn hoàn thành phải từ ngày bắt đầu trở đi.',
  'Invitation is no longer pending': 'Lời mời không còn hiệu lực.',
  'Registered account not found': 'Email này chưa đăng ký TaskFlow.',
  'Account not available': 'Không tìm thấy tài khoản khả dụng.',
  'Task not found': 'Công việc này không còn khả dụng.',
  'You cannot edit this task': 'Bạn không có quyền sửa công việc này.',
  'Project is archived': 'Dự án đã lưu trữ.',
  'Workspace is archived': 'Không gian đã lưu trữ.',
}
let access = ''
let epoch = 0
let renewing: Promise<void> | undefined
let expired: () => void = () => {}
export function onExpiry(fn: () => void) {
  expired = fn
}
export function forget() {
  epoch++
  access = ''
  cache.clear()
  expired()
}

async function send<T>(
  path: string,
  method: string,
  data?: unknown,
  token = '',
  signal?: AbortSignal,
  binary = false,
): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api/v1' + path, {
      method,
      credentials: 'include',
      signal,
      headers: {
        Accept: binary ? 'application/octet-stream, image/jpeg, text/csv, application/zip, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/problem+json' : 'application/json, application/problem+json',
        'X-TaskFlow-CSRF': '1',
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(data !== undefined && !(data instanceof FormData) && { 'Content-Type': 'application/json' }),
      },
      body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, 'Không kết nối được máy chủ. Hãy kiểm tra mạng và backend.')
  }
  if (res.status === 204) return undefined as T
  if (res.ok && binary) return await res.blob() as T
  const text = await res.text()
  let body
  try {
    body = text ? JSON.parse(text) : undefined
  } catch {
    throw new ApiError(res.status, fallback[res.status] || 'Phản hồi API không hợp lệ. Kiểm tra proxy và backend.')
  }
  if (!res.ok) {
    const msg =
      body?.errors &&
      Object.entries(body.errors)
        .map(([key, value]) => key + ' — ' + value)
        .join(' · ')
    throw new ApiError(
      res.status,
      vi[body?.detail] ||
        msg ||
        fallback[res.status] ||
        body?.detail ||
        body?.message ||
        'Máy chủ gặp lỗi. Vui lòng thử lại.',
    )
  }
  return body
}

async function obtain(path: string, data?: unknown) {
  const start = epoch
  const token = await send<{ accessToken: string }>(path, 'POST', data)
  if (epoch !== start) throw new ApiError(401, fallback[401])
  access = token.accessToken
}
function refresh() {
  if (!renewing)
    renewing = obtain('/auth/refresh').finally(() => {
      renewing = undefined
    })
  return renewing
}
export async function api<T = void>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
  binary = false,
): Promise<T> {
  const token = access,
    start = epoch
  try {
    const result = await send<T>(path, method, body, token, signal, binary)
    if (epoch !== start) throw new ApiError(401, fallback[401])
    return result
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || epoch !== start) throw e
    try {
      if (token === access) await refresh()
      if (epoch !== start) throw e
      const result = await send<T>(path, method, body, access, signal, binary)
      if (epoch !== start) throw new ApiError(401, fallback[401])
      return result
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401 && epoch === start) forget()
      throw failure
    }
  }
}
export const fileBlob = (path: string, signal?: AbortSignal) => api<Blob>(path, 'GET', undefined, signal, true)
export function uploadFile<T>(path: string, file: File, method = 'POST') {
  const data = new FormData(); data.append('file', file)
  return api<T>(path, method, data)
}
export const session = {
  async resume() {
    try {
      await refresh()
      return await api<Me>('/users/me')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null
      throw e
    }
  },
  async signIn(email: string, password: string) {
    await obtain('/auth/login', { email, password })
    return api<Me>('/users/me')
  },
  options: () => send<{ emailRegistrationEnabled: boolean; googleClientId: string; passwordResetEnabled: boolean }>('/auth/options', 'GET'),
  passwordResetCode: (email: string) => send<void>('/auth/password-reset-code', 'POST', { email }),
  verifyPasswordResetCode: (email: string, code: string) =>
    send<{ resetToken: string }>('/auth/verify-password-reset-code', 'POST', { email, code }),
  resetPassword: (email: string, resetToken: string, newPassword: string) =>
    send<void>('/auth/reset-password', 'POST', { email, resetToken, newPassword }),
  registrationCode: (email: string) => send<void>('/auth/registration-code', 'POST', { email }),
  register: (fullName: string, email: string, password: string, code: string) =>
    send('/auth/register', 'POST', { fullName, email, password, code }),
  googleChallenge: () => send<{ nonce: string }>('/auth/google/challenge', 'POST'),
  async signInGoogle(credential: string, currentPassword?: string) {
    await obtain('/auth/google', { credential, currentPassword })
    return api<Me>('/users/me')
  },
  async logout() {
    await renewing?.catch(() => {})
    await send('/auth/logout', 'POST', undefined, access)
    forget()
  },
}
export const query = <T>(path: string) => ({
  queryKey: [path],
  queryFn: ({ signal }: { signal: AbortSignal }) => api<T>(path, 'GET', undefined, signal),
})
export function useData<T>(path: string, enabled = true) {
  return useQuery({ ...query<T>(path), enabled })
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Đã có lỗi xảy ra.')
