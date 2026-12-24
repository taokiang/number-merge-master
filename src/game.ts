import paths from './config/board-assets.json'
import { initialBoard } from './config/tutorial'
import { drawStartup, type StartupContext } from './platform/wechat/startup'
import { layout, hitCell } from './ui/components/board-layout'
import { drawBoard, type BoardContext, type Picture } from './ui/screens/tutorial-board'

const canvas = wx.createCanvas()
const raw = canvas.getContext('2d')
if (!raw) throw new Error('无法初始化微信小游戏 2D 画布')
const ctx = raw as BoardContext & StartupContext & {scale(x:number,y:number):void}
const images = new Map<string, Picture>()
let selected = -1
let ready = false
let failed = false

function viewport() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
  const {windowWidth: width, windowHeight: height, safeArea} = info
  const ratio = Math.min(2, Math.max(1, info.pixelRatio || 1))
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  ctx.scale(canvas.width/width, canvas.height/height)
  let top = safeArea?.top ?? 0
  try {
    const bottom = wx.getMenuButtonBoundingClientRect().bottom
    top = bottom > 0 ? Math.max(top,bottom) : top + 44
  } catch { top += 44 }
  return { width, height, top: top+4, bottom: Math.min(height,safeArea?.bottom ?? height)-4,
    left: safeArea?.left ?? 0, right: Math.min(width,safeArea?.right ?? width) }
}

let view = viewport()
let board = layout(view)
function render() {
  if (ready && view.width <= view.height) {
    drawBoard(ctx, view, board, images, selected)
    return
  }
  drawStartup(ctx,view.width,view.height)
  if (failed || view.width > view.height) {
    ctx.font = '16px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
    ctx.fillText(failed ? '素材加载失败，轻触重试' : '请竖屏游戏',view.width/2,view.height/2+40)
  }
}
function resize() {
  view = viewport()
  board = layout(view)
  selected = -1
  render()
}

async function load() {
  failed = false
  render()
  try {
    const entries = await Promise.all(Object.entries(paths).map(([key,path]) =>
      new Promise<[string, Picture]>((resolve,reject) => {
        const img = wx.createImage()
        img.onload = () => resolve([key,img])
        img.onerror = reject
        img.src = 'assets/ui/' + path
      })))
    for (const [key,img] of entries) images.set(key,img)
    ready = true
  } catch { failed = true }
  render()
}
wx.onTouchStart(({touches}) => {
  const point = touches[0]
  if (!point || touches.length !== 1) return
  if (failed) { void load(); return }
  if (!ready || view.width > view.height) return
  const index = hitCell(board,point.clientX,point.clientY)
  selected = initialBoard[index] ? index : -1
  render()
})
wx.onTouchCancel(() => { selected = -1; render() })
wx.onWindowResize(resize)
wx.onShow(resize)
void load()
