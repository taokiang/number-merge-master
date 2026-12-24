export interface Viewport {
  width: number
  height: number
  top: number
  bottom: number
  left: number
  right: number
}

export function layout(v: Viewport) {
  const available = v.bottom - v.top
  const cx = (v.left + v.right) / 2
  const unit = Math.min((v.right - v.left) / 5.7, available / 11.6)
  const size = unit * 0.91
  const top = v.top + (available - 11.6 * unit) / 2
  const cells = Array.from({length: 35}, (_, index) => ({
    x: cx + (index % 5 - 2) * unit - size / 2,
    y: top + (1.95 + Math.floor(index / 5)) * unit,
    size
  }))
  return { cx, top, unit, cells }
}

export function hitCell(board: ReturnType<typeof layout>, x: number, y: number): number {
  return board.cells.findIndex(c => x >= c.x && x < c.x + c.size && y >= c.y && y < c.y + c.size)
}
