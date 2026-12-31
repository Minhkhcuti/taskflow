export const states = {
  BACKLOG: 'Ý tưởng',
  TODO: 'Cần làm',
  IN_PROGRESS: 'Đang làm',
  IN_REVIEW: 'Chờ duyệt',
  DONE: 'Hoàn tất',
}
export const priorities = { URGENT: 'Khẩn cấp', HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' }
export const roles = { OWNER: 'Chủ sở hữu', ADMIN: 'Quản trị viên', MEMBER: 'Thành viên' }
export const invites = {
  PENDING: 'Đang chờ',
  ACCEPTED: 'Đã tham gia',
  DECLINED: 'Đã từ chối',
  CANCELED: 'Đã hủy',
  EXPIRED: 'Hết hạn',
}
export type Role = keyof typeof roles
export type Status = keyof typeof states
export type Priority = keyof typeof priorities
type Lifecycle = 'ACTIVE' | 'ARCHIVED'
export type Me = {
  avatarRevision?: string | null
  systemRole: 'USER' | 'ADMIN'
  id: number
  fullName: string
  email: string
  createdAt: string
  updatedAt: string
}
export type Member = {
  avatarRevision?: string | null
  userId: number
  fullName: string
  joinedAt: string
  role?: Role
  workspaceRole?: Role
}
export type Space = {
  id: number
  name: string
  description: string | null
  status: Lifecycle
  myRole: Role
  createdBy: number
  createdAt: string
  updatedAt: string
}
export type Project = Space & {
  workspaceId: number
  workspaceStatus: Lifecycle
  projectMember: boolean
}
export type Invite = {
  id: number
  workspaceId: number
  workspaceName: string
  workspaceStatus: Lifecycle
  recipientName: string
  recipientId: number
  inviterName: string
  status: keyof typeof invites
  createdAt: string
  expiresAt: string
}
export type Progress = { totalTasks: number; completedTasks: number; progressPercent: number }
export type Dashboard = Progress & {
  workspaceId: number | null
  workspaces: number
  activeWorkspaces: number
  projects: number
  activeProjects: number
  myOpenTasks: number
  overdueTasks: number
  tasksByStatus: Record<Status, number>
}
export type Task = {
  id: number
  projectId: number
  creatorId: number
  assigneeId: number | null
  title: string
  description: string | null
  status: Status
  priority: Priority
  startDate: string | null
  dueDate: string | null
  position: number
  version: number
  createdAt: string
  updatedAt: string
  canEdit: boolean
  canAssign: boolean
  canDelete: boolean
}
export type Board = {
  projectId: number
  readOnly: boolean
  revision: string
  columns: { status: Status; tasks: Task[] }[]
}
export type Page = {
  items: Task[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}
export type Note = {
  id: number
  taskId: number
  authorId: number
  authorName: string
  content: string
  createdAt: string
  updatedAt: string
  canEdit: boolean
  canDelete: boolean
}
export const statuses = Object.keys(states) as Status[]
export const today = () => new Date().toLocaleDateString('sv-SE')
export const date = (iso: string, full = false) =>
  new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: full ? 'numeric' : undefined,
  })
export const late = (t: Task) =>
  Boolean(t.dueDate && t.dueDate < new Date().toISOString().slice(0, 10) && t.status !== 'DONE')
export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/)
  return (parts.length > 1 ? parts[0][0] + parts.at(-1)![0] : name.slice(0, 2)).toUpperCase()
}
export const writable = (w: Space) => w.status === 'ACTIVE' && w.myRole !== 'MEMBER'
export const byId = (members: Member[], id: number | null) =>
  members.find((m) => m.userId === id)?.fullName
