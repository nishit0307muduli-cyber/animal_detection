// Web Audio API Synthesizer for Tactical Railway Alert Sounds
let audioCtx = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (AudioContext) {
      audioCtx = new AudioContext()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function playSound(type = 'ping', enabled = true) {
  if (!enabled) return
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime

    if (type === 'danger') {
      // 2-tone urgent alarm beep
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const gain = ctx.createGain()

      osc1.type = 'sawtooth'
      osc2.type = 'sine'
      osc1.frequency.setValueAtTime(880, now) // A5
      osc1.frequency.setValueAtTime(660, now + 0.15)
      osc1.frequency.setValueAtTime(880, now + 0.3)

      osc2.frequency.setValueAtTime(440, now)
      osc2.frequency.setValueAtTime(330, now + 0.15)
      osc2.frequency.setValueAtTime(440, now + 0.3)

      gain.gain.setValueAtTime(0.12, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5)

      osc1.connect(gain)
      osc2.connect(gain)
      gain.connect(ctx.destination)

      osc1.start(now)
      osc2.start(now)
      osc1.stop(now + 0.5)
      osc2.stop(now + 0.5)
    } else if (type === 'warning') {
      // Warning chime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'triangle'
      osc.frequency.setValueAtTime(587.33, now) // D5
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.2) // G5

      gain.gain.setValueAtTime(0.15, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now)
      osc.stop(now + 0.35)
    } else if (type === 'clear') {
      // Harmonic friendly chime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(523.25, now) // C5
      osc.frequency.setValueAtTime(659.25, now + 0.1) // E5
      osc.frequency.setValueAtTime(783.99, now + 0.2) // G5

      gain.gain.setValueAtTime(0.08, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now)
      osc.stop(now + 0.4)
    } else if (type === 'horn') {
      // Powerful Locomotive Air Horn (Dual-Tone Triad chord: D#4 ~311Hz, F#4 ~370Hz, A#4 ~466Hz)
      const freqs = [311.13, 369.99, 466.16]
      const duration = 0.8
      const masterGain = ctx.createGain()
      masterGain.gain.setValueAtTime(0.01, now)
      masterGain.gain.linearRampToValueAtTime(0.25, now + 0.05)
      masterGain.gain.setValueAtTime(0.25, now + duration - 0.1)
      masterGain.gain.linearRampToValueAtTime(0.001, now + duration)
      masterGain.connect(ctx.destination)

      freqs.forEach(f => {
        const osc = ctx.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(f, now)
        osc.connect(masterGain)
        osc.start(now)
        osc.stop(now + duration)
      })
    } else if (type === 'brake') {
      // Pneumatic Air Brake Hiss & Emergency Warning
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(220, now)
      osc.frequency.linearRampToValueAtTime(110, now + 0.6)
      gain.gain.setValueAtTime(0.15, now)
      gain.gain.linearRampToValueAtTime(0.001, now + 0.6)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.6)
    } else {
      // Standard scan ping
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(987.77, now) // B5
      gain.gain.setValueAtTime(0.06, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now)
      osc.stop(now + 0.12)
    }
  } catch (err) {
    console.debug('Audio play failed', err)
  }
}
