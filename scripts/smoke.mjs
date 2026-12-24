import { createCanvas, Image } from "@napi-rs/canvas"
import { writeFile, mkdir } from "node:fs/promises"
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const read = name => readFile('dist/' + name, 'utf8')
const project = JSON.parse(await read('project.config.json'))
const template = JSON.parse(await readFile('project.config.json', 'utf8'))
assert.equal(project.compileType, 'game')
assert.equal(project.appid, process.env.WECHAT_APPID?.trim() || template.appid)
assert.equal(JSON.parse(await read('game.json')).deviceOrientation, 'portrait')
const entry = await read('game.js')
const assets = JSON.parse(await readFile('src/config/board-assets.json', 'utf8'))
const assetCount = Object.keys(assets).length

const canvas = createCanvas(1,1)
const events = {}
const pending = []
const paths = new Set()
const store = new Map()
// 冒烟关注普通对局：预置教学已完成，首次教学流程由验收用例单独覆盖。
store.set('nmm.records', JSON.stringify({ bestScore: 0, bestMaxNumber: 0, bestMaxChain: 0, tutorialDone: true }))
let shouldFail = true
let info = {windowWidth: 320, windowHeight: 568, pixelRatio: 1}
const wx = {
  createCanvas: () => canvas,
  getWindowInfo: () => info,
  getMenuButtonBoundingClientRect: () => ({bottom: info.windowWidth === 320 ? 54 : 90}),
  onTouchStart(fn) { events.start = fn },
  onTouchMove(fn) { events.move = fn },
  onTouchEnd(fn) { events.end = fn },
  onTouchCancel(fn) { events.cancel = fn },
  onWindowResize(fn) { events.resize = fn },
  onShow(fn) { events.show = fn },
  onHide(fn) { events.hide = fn },
  getStorageSync: key => store.has(key) ? store.get(key) : '',
  setStorageSync: (key, value) => { store.set(key, String(value)) },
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
const FIXED_NOW = 20261224
const sandbox = {
  wx,
  Date: { now: () => FIXED_NOW },
  setInterval: () => 0,
  clearInterval: () => {}
}
const tick = () => new Promise(resolve => setImmediate(resolve))
const point = (x, y, id = 1) => ({ identifier: id, clientX: x, clientY: y })
const start = (x, y, id = 1) => events.start({ touches: [point(x, y, id)] })
const move = (x, y, id = 1) => events.move({ touches: [point(x, y, id)] })
const end = (x, y, id = 1) => events.end({ touches: [], changedTouches: [point(x, y, id)] })

runInNewContext(entry, sandbox, { timeout: 1000 })
await tick()
shouldFail = false
start(160, 300)
end(160, 300)
assert.equal(pending.length, assetCount)
await Promise.all(pending)
await tick()
assert.equal(paths.size, assetCount)

const capture = () => canvas.toBuffer('image/png')
const home = capture()
// 首页无存档时点击「开始游戏」（320x568 主按钮中心）
start(160, 449)
end(160, 449)
const initial = capture()
assert.notDeepEqual(home, initial, '点击开始游戏应进入对局')
assert.ok(store.has('nmm.save.A'), '开局应写入存档')

// 空盘格按下不产生拖动也不改画面
start(160, 250)
end(160, 250)
assert.deepEqual(initial, capture(), '空格起拖应无变化')

// 固定种子 20261224：A6=4, B6=4 可合成。拖动显示预览，松手提交。
const A6 = [72.76, 381.01]
const B6 = [116.38, 381.01]
start(...A6)
move(...B6)
const previewing = capture()
assert.notDeepEqual(initial, previewing, '拖动应显示预览高亮')
start(...A6, 2) // 第二指忽略
move(...B6, 2)
assert.deepEqual(previewing, capture(), '第二指不应改变预览')
end(...B6)
const afterMerge = capture()
assert.notDeepEqual(previewing, afterMerge, '松手应提交并更新盘面')

// 键盘/拖回阈值内取消
start(...A6)
move(A6[0] + 4, A6[1])
end(A6[0] + 4, A6[1])
assert.deepEqual(afterMerge, capture(), '阈值内松开应取消')

// 高分屏 2 倍渲染后仍可拖动（B6=5 左移到 A6 空位，触发补行）
info = {windowWidth:390, windowHeight:844, pixelRatio:3, safeArea:{top:47,bottom:810,left:0,right:390}}
events.resize()
assert.equal(canvas.width, 780)
assert.equal(canvas.height, 1688)
const wide = capture()
assert.notDeepEqual(afterMerge, wide)
const B6w = [133.62, 548.56]
const A6w = [72.24, 548.56]
start(...B6w)
move(...A6w)
assert.notDeepEqual(wide, capture(), '高分屏拖动应显示预览')
end(...A6w)
const afterRefill = capture()
assert.notDeepEqual(wide, afterRefill, '松手应完成补行')

// 切后台再返回画面一致
events.hide()
events.show()
assert.deepEqual(afterRefill, capture(), '前后台切换不应改变盘面')

if (process.env.BOARD_PREVIEW) {
  await mkdir('work', {recursive:true})
  await writeFile('work/home.png', home)
  await writeFile('work/compact.png', previewing)
  await writeFile('work/portrait.png', afterRefill)
}
assert.throws(() => runInNewContext(entry, {
  wx: {
    onTouchStart() {}, onTouchMove() {}, onTouchEnd() {}, onTouchCancel() {},
    createCanvas: () => ({ getContext: () => null })
  }
}, { timeout: 1000 }), /无法初始化/)
console.log('通过：微信模拟入口、' + assetCount + ' 素材、首页开局与存档、拖动预览/提交、补行、前后台与两种分辨率')
