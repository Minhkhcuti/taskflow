import { useSyncExternalStore } from 'react'
import { Gauge } from 'lucide-react'

export type GlassQuality = 'smooth' | 'detail'
const key = 'tf-glass-quality'
function read(): GlassQuality {
  try { return localStorage.getItem(key) === 'detail' ? 'detail' : 'smooth' }
  catch { return 'smooth' }
}
let quality = read()
const listeners = new Set<() => void>()
function apply(next: GlassQuality) {
  quality = next
  document.documentElement.dataset.glassQuality = next
  listeners.forEach(listener => listener())
}
apply(quality)
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) apply(read())
})
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function useGlassQuality() {
  return useSyncExternalStore(subscribe, () => quality, () => 'smooth' as GlassQuality)
}
export function setGlassQuality(next: GlassQuality) {
  try { localStorage.setItem(key, next) } catch { /* Session-only preference. */ }
  apply(next)
}

export function GlassQualityControl({ compact = false }: { compact?: boolean }) {
  const value = useGlassQuality()
  return compact ? (
    <button className="authQuality" type="button" aria-label="Đổi chất lượng hiệu ứng" aria-pressed={value === 'detail'} title="Đổi chất lượng hiệu ứng"
      onClick={() => setGlassQuality(value === 'smooth' ? 'detail' : 'smooth')}>
      <Gauge size={16}/> <span>{value === 'smooth' ? 'Mượt' : 'Chi tiết'}</span>
    </button>
  ) : (
    <section className="glass panel qualityPanel">
      <h2><Gauge size={19}/> Hiệu ứng đồ họa</h2>
      <p>Áp dụng trên trình duyệt này, không thay đổi dữ liệu tài khoản.</p>
      <label>
        Chất lượng kính
        <select value={value} onChange={e => setGlassQuality(e.target.value === 'detail' ? 'detail' : 'smooth')}>
          <option value="smooth">Mượt (khuyên dùng)</option>
          <option value="detail">Chi tiết (thêm khúc xạ)</option>
        </select>
      </label>
      <small>{value === 'smooth' ? 'Giữ độ trong, viền sáng và chuyển động; hạn chế bộ lọc GPU.' : 'Thêm khúc xạ ở viền đăng nhập và kính mờ trên thanh điều hướng khi thiết bị hỗ trợ.'}</small>
    </section>
  )
}
