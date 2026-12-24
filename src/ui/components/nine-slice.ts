export interface SliceImage {
  width: number
  height: number
}

export interface SliceContext<Image extends SliceImage = SliceImage> {
  drawImage(image: Image, sx: number, sy: number, sw: number, sh: number,
    dx: number, dy: number, dw: number, dh: number): void
}

// 九宫格绘制：四角按源图比例缩放，四条边与中间区域拉伸，避免整图拉伸把圆角拉变形。
// margin 为源图四角保留的像素宽度；corner 为目标四角的边长，默认与 margin 相同。
export function drawNineSlice<Image extends SliceImage>(
  ctx: SliceContext<Image>, image: Image,
  x: number, y: number, width: number, height: number,
  margin: number, corner = margin
): void {
  const m = Math.min(margin, image.width / 2, image.height / 2)
  const c = Math.min(corner, width / 2, height / 2)
  const sx: [number, number, number, number] = [0, m, image.width - m, image.width]
  const sy: [number, number, number, number] = [0, m, image.height - m, image.height]
  const dx: [number, number, number, number] = [x, x + c, x + width - c, x + width]
  const dy: [number, number, number, number] = [y, y + c, y + height - c, y + height]
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const sw = sx[col + 1]! - sx[col]!
      const sh = sy[row + 1]! - sy[row]!
      const dw = dx[col + 1]! - dx[col]!
      const dh = dy[row + 1]! - dy[row]!
      if (sw > 0 && sh > 0 && dw > 0 && dh > 0) {
        ctx.drawImage(image, sx[col]!, sy[row]!, sw, sh, dx[col]!, dy[row]!, dw, dh)
      }
    }
  }
}
