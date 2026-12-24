import { createCanvas, Image } from "@napi-rs/canvas"
import { writeFile, mkdir } from "node:fs/promises"
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const read = name => readFile('dist/' + name, 'utf8')
const project = JSON.parse(await read('project.config.json'))
assert.equal(project.compileType, 'game')
assert.equal(project.appid, process.env.WECHAT_APPID?.trim() || 'touristappid')
assert.equal(JSON.parse(await read('game.json')).deviceOrientation, 'portrait')
const entry = await read('game.js')

const canvas = createCanvas(1,1)
const events = {}
const pending = []
const paths = new Set()
let shouldFail = true
let info = {windowWidth: 320, windowHeight: 568, pixelRatio: 1}
const wx = {
  createCanvas: () => canvas,
  getWindowInfo: () => info,
  getMenuButtonBoundingClientRect: () => ({bottom: info.windowWidth === 320 ? 54 : 90}),
  onTouchStart(fn) { events.touch = fn },
  onTouchCancel(fn) { events.cancel = fn },
  onWindowResize(fn) { events.resize = fn },
  onShow(fn) { events.show = fn },
  createImage() {
    const image = new Image()
    const original = Object.getOwnPropertyDescriptor(Image.prototype,'src')
    Object.defineProperty(image,'src',{set(path) {
      paths.add(path)
      if (shouldFail) { image.onerror(new Error('模拟首次加载失败')); return }
      const done = image.onload
      pending.push(new Promise((resolve,reject) => {
        image.onload = () => { done(); resolve() }
        image.onerror = reject
        original.set.call(image,'dist/' + path)
      }))
    }})
    return image
  }
}
const tick = () => new Promise(resolve => setImmediate(resolve))
const tap = (clientX,clientY) => events.touch({touches:[{clientX,clientY}]})
runInNewContext(entry, { wx }, { timeout: 1000 })
await tick()
shouldFail = false
tap(160,300)
assert.equal(pending.length,11)
await Promise.all(pending)
await tick()
assert.equal(paths.size,11)
const capture = () => canvas.toBuffer('image/png')
const before = capture()
tap(73,425)
const after = capture()
assert.notDeepEqual(before,after,'小屏 A7 应高亮')
events.cancel()
assert.deepEqual(before,capture())
info = {windowWidth:390,windowHeight:844,pixelRatio:3,safeArea:{top:47,bottom:810,left:0,right:390}}
events.resize()
assert.equal(canvas.width,780)
assert.equal(canvas.height,1688)
const full = capture()
tap(71,632)
const focused = capture()
assert.notDeepEqual(full,focused,'高分屏 A7 应高亮')
events.touch({touches:[{clientX:130,clientY:632},{clientX:190,clientY:632}]})
assert.deepEqual(focused,capture())
tap(195,220)
assert.deepEqual(full,capture())
events.show()
assert.deepEqual(full,capture())
if (process.env.BOARD_PREVIEW) {
  await mkdir('work',{recursive:true})
  await writeFile('work/compact.png',after)
  await writeFile('work/portrait.png',focused)
}
assert.throws(() => runInNewContext(entry, {
  wx: { createCanvas: () => ({ getContext: () => null }) }
}, { timeout: 1000 }), /无法初始化/)
console.log('通过：微信模拟入口、素材重试、两种分辨率、触摸与恢复')
