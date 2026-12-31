import { useEffect, useRef } from 'react'

// One static drawing per theme. A seeded landscape stays still across route changes.
function draw(c: HTMLCanvasElement, night: boolean) {
  const ctx = c.getContext('2d')!
  const W = (c.width = 2200),
    H = (c.height = 1450)
  const ink = (light: string, dark: string) => (night ? dark : light)
  let seed = 793
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  function grad(y: number, b: number, stops: string[]) {
    const g = ctx.createLinearGradient(0, y, 0, b)
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
    return g
  }
  function disc(x: number, y: number, r: number, color: string | CanvasGradient) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    disc(x, y, r, g)
  }
  const sea = 964,
    sx = 1550,
    sy = 572
  ctx.fillStyle = grad(
    0,
    sea,
    night
      ? ['#121c48', '#344b82', '#73629e', '#ed968d']
      : ['#91bcf5', '#c1dafa', '#f9deea', '#ffb58b'],
  )
  ctx.fillRect(0, 0, W, H)
  glow(sx, sy, 610, ink('#ffbf8bdf', '#ffaf8945'))
  glow(sx, sy, 270, ink('#fff5adbd', '#c7dfff52'))
  if (night)
    for (let i = 0; i < 1100; i++) {
      ctx.globalAlpha = rnd() * 0.75
      disc(W * rnd(), rnd() * 630, 1.6 * rnd(), 'white')
    }
  ctx.globalAlpha = 1
  disc(sx, sy, 72, ink('#fffbe2', '#fff9db'))
  for (let i = 0; i < 80; i++) {
    const x = rnd() * W,
      y = rnd() * 650
    ctx.globalAlpha = rnd() * 0.09
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.036)
    ctx.scale(1, 0.03 + rnd() * 0.04)
    glow(0, 0, 70 + rnd() * 590, ink('#fffaf4ff', '#fcb7e1af'))
    ctx.restore()
  }
  ctx.globalAlpha = 1
  for (let i = 0; i < 6; i++) {
    const x = 1100 + i * 37,
      y = 366 + Math.sin(i * 2) * 28 - i * 7,
      s = 5 + rnd() * 10
    ctx.fillStyle = ink('#535786b0', '#191737')
    ctx.beginPath()
    ctx.moveTo(x - s, y - 3)
    ctx.quadraticCurveTo(x - 4, y - 4, x, y + 1)
    ctx.quadraticCurveTo(x + 6, y - 7, x + s, y - 5)
    ctx.quadraticCurveTo(x + 4, y - 3, x, y + 5)
    ctx.closePath()
    ctx.fill()
  }
  function pine(x: number, y: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y - h)
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 1; k <= 12; k++) {
        const t = (side === 1 ? 13 - k : k) / 12
        ctx.lineTo(x + side * t * h * (0.11 + rnd() * 0.1), y - h * (1 - t))
        ctx.lineTo(x + side * h * t * 0.052, y - h * (1 - t) + h * 0.01)
      }
    }
    ctx.fill()
  }
  function ridge(
    knots: number[],
    color: string,
    haze: string,
    level: number,
    rough: number,
    trees = 0,
  ) {
    const pts: number[] = []
    for (let x = 0; x <= W; x++) {
      const k = (x * (knots.length - 1)) / W,
        idx = Math.min(knots.length - 2, Math.floor(k))
      let v = knots[idx] + (knots[idx + 1] - knots[idx]) * (k - idx)
      for (let f = 1; f <= 32; f *= 2)
        v +=
          (rough * (Math.sin(x * f * 0.041 + f * 0.49) + 0.75 * Math.sin(x * f * 0.019 + f * 4))) /
          Math.pow(f, 0.72)
      pts.push(v + rnd() * 2)
    }
    ctx.fillStyle = grad(Math.min(...knots), level, [color, haze])
    ctx.beginPath()
    ctx.moveTo(0, level)
    pts.forEach((v, x) => ctx.lineTo(x, v))
    ctx.lineTo(W, level)
    ctx.closePath()
    ctx.fill()
    if (trees)
      for (let x = 0; x < W; x += 1 + rnd() * 3)
        pine(x, pts[Math.floor(x)] + 6, trees * (rnd() * 0.7 + 0.3), color)
  }
  ridge(
    [
      400, 371, 513, 598, 533, 621, 685, 729, 630, 686, 740, 700, 754, 708, 588, 603, 492, 562, 523,
      477, 557,
    ],
    ink('#aba5d7', '#53488a'),
    ink('#ffd4cf', '#c28299'),
    sea,
    14,
  )
  ridge(
    [
      552, 498, 439, 539, 532, 600, 699, 713, 742, 803, 761, 825, 744, 766, 654, 684, 598, 541, 626,
      520, 474,
    ],
    ink('#8c8bca', '#373568'),
    ink('#f8c2c6', '#97688f'),
    sea,
    11,
  )
  ridge(
    [551, 577, 642, 630, 741, 708, 756, 774, 845, 829, 873, 805, 791, 748, 690, 600, 583],
    ink('#7078b5', '#252d5e'),
    ink('#c1acdb', '#795d91'),
    sea,
    9,
    10,
  )
  ridge(
    [531, 640, 727, 756, 799, 814, 900, 891, 942, 985, 992, 916, 864, 770, 741, 659],
    ink('#425e98', '#1b204b'),
    ink('#978eca', '#574c85'),
    sea,
    7,
    24,
  )
  ridge(
    [793, 763, 824, 880, 903, 963, 984, 1044, 998, 1008, 997, 939, 801],
    ink('#324778', '#151b3f'),
    ink('#656ea8', '#383565'),
    sea,
    6,
    40,
  )
  const lake = document.createElement('canvas')
  lake.width = W
  lake.height = sea
  lake.getContext('2d')!.drawImage(c, 0, 0)
  ctx.fillStyle = grad(
    sea,
    H,
    night ? ['#b589a5', '#363d77', '#141f49'] : ['#ffdad6', '#adbfea', '#7099d5'],
  )
  ctx.fillRect(0, sea, W, H)
  for (let y = sea; y < H; y++) {
    const offset = 10 + (y - sea) * 0.065,
      dx = (rnd() - 0.5) * offset
    ctx.globalAlpha = 0.5 + rnd() * 0.25
    ctx.drawImage(lake, 0, sea - 1 - (y - sea) * 0.91, W, 1, dx, y, W, 1)
  }
  ctx.globalAlpha = 1
  glow(sx, sea + 18, 315, ink('#ffbb8ecc', '#ff979254'))
  for (let i = 0; i < 6000; i++) {
    const y = sea + rnd() * (H - sea),
      x = rnd() * W,
      shine = Math.abs(x - sx) < rnd() * (y - sea + 220) * 0.29
    ctx.globalAlpha = rnd() * (shine ? 0.94 : 0.23)
    ctx.fillStyle = shine ? '#fff6bf' : ink('#f4f2ff', '#adaffe')
    ctx.fillRect(x, y, 4 + rnd() * 46, 1 + rnd() * 2)
  }
  ctx.globalAlpha = 1
  ridge(
    [935, 1035, 1115, 1231, 1248, 1401, 1580, 1700, 1700, 1650, 1575, 1390, 1305, 1146, 1089, 975],
    ink('#213c70', '#121932'),
    ink('#122952', '#090d20'),
    H + 50,
    5,
    86,
  )
  for (let i = 0; i < 120; i++) {
    const right = i % 2 === 0,
      d = rnd() * 420
    pine(right ? W - d : d, 1190 + d * 0.69, 140 + rnd() * 370, ink('#142952', '#0c1127'))
  }
}
export function Landscape({ dark }: { dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let painted = false
    let frame = 0
    // The interim sign-in/session loading screen is not a reason to render
    // a large landscape that the modern auth or workspace will immediately hide.
    const visibleScene = () => canvas.getClientRects().length > 0 &&
      !!document.querySelector('.app:not(.dashboardShell), .login:not(.authExperience)')
    const update = () => {
      if (painted || frame || !visibleScene()) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (!painted && visibleScene()) {
          draw(canvas, dark)
          painted = true
          observer.disconnect()
          changes.disconnect()
        }
      })
    }
    const observer = new ResizeObserver(update)
    observer.observe(canvas)
    const changes = new MutationObserver(update)
    const root = document.getElementById('root')
    if (root) changes.observe(root, {childList:true})
    update()
    return () => { observer.disconnect(); changes.disconnect(); cancelAnimationFrame(frame) }
  }, [dark])
  return <canvas ref={ref} className="scene" aria-hidden="true" />
}
