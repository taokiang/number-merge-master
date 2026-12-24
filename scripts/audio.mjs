// 构建期合成小体积提示音与循环音乐（原始音，无第三方素材与授权问题）。
export const AUDIO_FILES = [
  {
    path: 'audio/tap.wav',
    rate: 11025, duration: 0.06,
    notes: [{ freq: 880, freqEnd: 660, start: 0, dur: 0.06, vol: 0.25, wave: 'sine' }]
  },
  {
    path: 'audio/merge.wav',
    rate: 11025, duration: 0.16,
    notes: [
      { freq: 660, freqEnd: 990, start: 0, dur: 0.16, vol: 0.32, wave: 'sine' },
      { freq: 1320, freqEnd: 1980, start: 0, dur: 0.12, vol: 0.08, wave: 'sine' }
    ]
  },
  {
    path: 'audio/addrow.wav',
    rate: 11025, duration: 0.2,
    notes: [{ freq: 260, freqEnd: 520, start: 0, dur: 0.2, vol: 0.3, wave: 'triangle' }]
  },
  {
    path: 'audio/alert.wav',
    rate: 11025, duration: 0.24,
    notes: [
      { freq: 880, start: 0, dur: 0.11, vol: 0.3, wave: 'triangle' },
      { freq: 660, start: 0.12, dur: 0.12, vol: 0.3, wave: 'triangle' }
    ]
  },
  {
    path: 'audio/tick.wav',
    rate: 11025, duration: 0.07,
    notes: [{ freq: 1100, start: 0, dur: 0.07, vol: 0.28, wave: 'sine' }]
  },
  {
    path: 'audio/win21.wav',
    rate: 11025, duration: 0.5,
    notes: [
      { freq: 523.25, start: 0, dur: 0.38, vol: 0.2, wave: 'sine' },
      { freq: 659.25, start: 0.04, dur: 0.38, vol: 0.2, wave: 'sine' },
      { freq: 783.99, start: 0.08, dur: 0.36, vol: 0.2, wave: 'sine' },
      { freq: 1046.5, start: 0.12, dur: 0.34, vol: 0.18, wave: 'sine' }
    ]
  },
  {
    path: 'audio/music.wav',
    rate: 8000, duration: 2.4,
    notes: [
      { freq: 261.63, start: 0, dur: 0.55, vol: 0.12, wave: 'triangle' },
      { freq: 329.63, start: 0.3, dur: 0.5, vol: 0.11, wave: 'triangle' },
      { freq: 392, start: 0.6, dur: 0.5, vol: 0.11, wave: 'triangle' },
      { freq: 329.63, start: 0.9, dur: 0.5, vol: 0.1, wave: 'triangle' },
      { freq: 220, start: 1.2, dur: 0.55, vol: 0.11, wave: 'triangle' },
      { freq: 261.63, start: 1.5, dur: 0.5, vol: 0.11, wave: 'triangle' },
      { freq: 329.63, start: 1.8, dur: 0.45, vol: 0.1, wave: 'triangle' },
      { freq: 392, start: 2.05, dur: 0.3, vol: 0.08, wave: 'triangle' }
    ]
  }
]

function sampleNote(note, t) {
  const progress = t / note.dur
  const freq = note.freq + ((note.freqEnd ?? note.freq) - note.freq) * progress
  const phase = 2 * Math.PI * freq * t
  const wave = note.wave === 'triangle'
    ? (2 / Math.PI) * Math.asin(Math.sin(phase))
    : Math.sign(Math.sin(phase)) * 0.5
  const attack = Math.min(1, t / 0.006)
  const release = Math.min(1, (note.dur - t) / Math.min(0.05, note.dur * 0.4))
  return wave * note.vol * Math.max(0, attack) * Math.max(0, release)
}

export function renderWav(spec) {
  const rate = spec.rate
  const total = Math.floor(rate * spec.duration)
  const mix = new Float64Array(total)
  for (const note of spec.notes) {
    const start = Math.floor((note.start ?? 0) * rate)
    const length = Math.floor(note.dur * rate)
    for (let i = 0; i < length && start + i < total; i++) {
      mix[start + i] += sampleNote(note, i / rate)
    }
  }
  const buffer = Buffer.alloc(44 + total * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + total * 2, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(total * 2, 40)
  for (let i = 0; i < total; i++) {
    const value = Math.max(-1, Math.min(1, mix[i]))
    buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2)
  }
  return buffer
}
