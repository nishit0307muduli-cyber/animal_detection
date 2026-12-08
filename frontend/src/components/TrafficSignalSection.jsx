import { useState, useRef, useEffect, useCallback } from 'react'
import {
  CircleDot, Upload, Camera, CameraOff, Play, Square, AlertTriangle,
  CheckCircle2, ShieldAlert, Clock, Sliders, Image as ImageIcon, RefreshCw
} from 'lucide-react'
import { detectTrafficSignalImage, formatApiError } from '../services/api'
import { prepareCameraImageForUpload } from '../utils/imagePrep'
import { playSound } from '../utils/audioAlert'

const STATE_BADGE_CLASSES = {
  red:               'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60',
  semaphore_stop:    'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60',
  yellow:            'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  double_yellow:     'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  green:             'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  semaphore_proceed: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  unknown:           'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
}

function RailwayAspectLamp({ activeState }) {
  // Standard Indian Railways 4-Aspect head top->bottom: Upper Yellow, Green, Lower Yellow, Red
  const topYellow = activeState === 'double_yellow'
  const lowerYellow = activeState === 'yellow' || activeState === 'double_yellow'
  const greenLit = activeState === 'green' || activeState === 'semaphore_proceed'
  const redLit = activeState === 'red' || activeState === 'semaphore_stop'

  return (
    <div className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-slate-900 border border-slate-700 flex-shrink-0">
      <span className={`w-2.5 h-2.5 rounded-full transition-opacity ${topYellow ? 'bg-amber-400 opacity-100' : 'bg-amber-950 opacity-40'}`} />
      <span className={`w-2.5 h-2.5 rounded-full transition-opacity ${greenLit ? 'bg-emerald-400 opacity-100' : 'bg-emerald-950 opacity-40'}`} />
      <span className={`w-2.5 h-2.5 rounded-full transition-opacity ${lowerYellow ? 'bg-amber-400 opacity-100' : 'bg-amber-950 opacity-40'}`} />
      <span className={`w-2.5 h-2.5 rounded-full transition-opacity ${redLit ? 'bg-red-500 opacity-100' : 'bg-red-950 opacity-40'}`} />
    </div>
  )
}

export default function TrafficSignalSection({ backendOnline, soundEnabled = true }) {
  const [mode, setMode] = useState('image') // 'image' | 'live'
  const [confidence, setConfidence] = useState(0.35)
  const [showLabels, setShowLabels] = useState(true)
  const [showConf, setShowConf] = useState(true)

  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [result, setResult] = useState(null)
  const fileInputRef = useRef(null)

  const videoRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const offscreenCanvasRef = useRef(null)
  const streamRef = useRef(null)
  const loopRef = useRef(null)
  const isStreamingRef = useRef(false)
  const isDetectingRef = useRef(false)

  const [isStreaming, setIsStreaming] = useState(false)
  const [liveDetections, setLiveDetections] = useState([])
  const [liveLatency, setLiveLatency] = useState(0)
  const [liveAlertLevel, setLiveAlertLevel] = useState('none')
  const [liveAlertMsg, setLiveAlertMsg] = useState('')

  const stopCamera = useCallback(() => {
    isStreamingRef.current = false
    if (loopRef.current) {
      clearTimeout(loopRef.current)
      loopRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setIsStreaming(false)
    setLiveDetections([])
    setLiveAlertLevel('none')
    setLiveAlertMsg('')
    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d')
      ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height)
    }
  }, [])

  useEffect(() => () => stopCamera(), [stopCamera])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleAnalyzeFile = async (file) => {
    if (!file) return
    setError(null)
    setResult(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(URL.createObjectURL(file))
    setLoading(true)

    try {
      const prepared = await prepareCameraImageForUpload(file)
      const { data } = await detectTrafficSignalImage(
        prepared,
        { confidence, showLabels, showConf },
        { returnImage: true, fastMode: false }
      )
      setResult(data)
      if (soundEnabled && data.count > 0) {
        if (data.alert_level === 'danger') playSound('danger', true)
        else if (data.alert_level === 'warning') playSound('warning', true)
        else playSound('clear', true)
      }
    } catch (err) {
      setError(formatApiError(err, 'Railway signal detection failed.'))
    } finally {
      setLoading(false)
    }
  }

  const drawLiveOverlay = useCallback((dets, vw, vh, srcSize) => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    canvas.width = vw
    canvas.height = vh
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, vw, vh)

    const sx = srcSize?.width ? vw / srcSize.width : 1
    const sy = srcSize?.height ? vh / srcSize.height : 1

    dets.forEach((d) => {
      const b = d.bbox
      if (!b) return
      const x = b.x1 * sx
      const y = b.y1 * sy
      const bw = (b.x2 - b.x1) * sx
      const bh = (b.y2 - b.y1) * sy
      const stroke =
        (d.state === 'red' || d.state === 'semaphore_stop') ? '#ef4444' :
        (d.state === 'yellow' || d.state === 'double_yellow') ? '#f59e0b' :
        (d.state === 'green' || d.state === 'semaphore_proceed') ? '#22c55e' : '#94a3b8'

      ctx.strokeStyle = stroke
      ctx.lineWidth = 3
      ctx.strokeRect(x, y, bw, bh)

      const txt = `${d.state.replace('_', ' ').toUpperCase()} ${(d.confidence * 100).toFixed(0)}%`
      ctx.font = 'bold 12px monospace'
      const tw = ctx.measureText(txt).width
      const ty = Math.max(22, y)
      ctx.fillStyle = stroke
      ctx.fillRect(x, ty - 22, tw + 10, 22)
      ctx.fillStyle = d.state.includes('yellow') ? '#0f172a' : '#ffffff'
      ctx.fillText(txt, x + 5, ty - 6)
    })
  }, [])

  const processLiveFrame = useCallback(async () => {
    if (isDetectingRef.current || !videoRef.current || !isStreamingRef.current) return
    const video = videoRef.current
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return

    const vw = video.videoWidth
    const vh = video.videoHeight
    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas')
    }
    const offscreen = offscreenCanvasRef.current
    const targetW = 416
    const targetH = Math.round((vh / vw) * targetW) || 312
    offscreen.width = targetW
    offscreen.height = targetH
    offscreen.getContext('2d', { alpha: false }).drawImage(video, 0, 0, targetW, targetH)

    isDetectingRef.current = true
    const t0 = performance.now()
    try {
      const blob = await new Promise((res) => offscreen.toBlob(res, 'image/jpeg', 0.7))
      if (!blob || !isStreamingRef.current) return
      const file = new File([blob], 'railway_signal_frame.jpg', { type: 'image/jpeg' })
      const { data } = await detectTrafficSignalImage(
        file,
        { confidence, showLabels, showConf },
        { returnImage: false, fastMode: true }
      )
      setError(null)
      setLiveLatency(Math.round(performance.now() - t0))
      const dets = data.detections ?? []
      setLiveDetections(dets)
      setLiveAlertLevel(data.alert_level || 'none')
      setLiveAlertMsg(data.alert_message || '')
      drawLiveOverlay(dets, vw, vh, data.image_size || { width: targetW, height: targetH })
    } catch (err) {
      setError(formatApiError(err, 'Live railway signal inference error'))
    } finally {
      isDetectingRef.current = false
    }
  }, [confidence, showLabels, showConf, drawLiveOverlay])

  const scheduleLoop = useCallback(() => {
    if (!isStreamingRef.current) return
    loopRef.current = setTimeout(async () => {
      if (!isStreamingRef.current) return
      await processLiveFrame()
      if (isStreamingRef.current) {
        loopRef.current = setTimeout(scheduleLoop, 180)
      }
    }, 50)
  }, [processLiveFrame])

  const startCamera = async () => {
    setError(null)
    stopCamera()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      isStreamingRef.current = true
      setIsStreaming(true)
      scheduleLoop()
    } catch (err) {
      setError(`Camera access failed: ${err.message || 'Permission denied'}`)
    }
  }

  const dominantState = (() => {
    const dets = mode === 'live' ? liveDetections : (result?.detections ?? [])
    if (dets.some((d) => d.state === 'red' || d.state === 'semaphore_stop')) return 'red'
    if (dets.some((d) => d.state === 'double_yellow')) return 'double_yellow'
    if (dets.some((d) => d.state === 'yellow')) return 'yellow'
    if (dets.some((d) => d.state === 'green' || d.state === 'semaphore_proceed')) return 'green'
    return null
  })()

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Module Header */}
      <div className="enterprise-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <RailwayAspectLamp activeState={dominantState} />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
                Railway Signalling Module 02
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Custom-Trained YOLOv8 Railway Signal Model (4-Aspect + Semaphore)
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1">
              AI Railway Signal Detection & Aspect Recognition
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => { stopCamera(); setMode('image') }}
            className={`tab-btn ${mode === 'image' ? 'active' : ''}`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Image Analysis</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`tab-btn ${mode === 'live' ? 'active' : ''}`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Live Camera</span>
          </button>
        </div>
      </div>

      {!backendOnline && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>Backend server is connecting or offline. Start the FastAPI server to run Railway Signal AI inference.</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-5 space-y-5">
          {mode === 'image' ? (
            <div className="enterprise-card p-5 space-y-4">
              <p className="section-title">
                <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Upload Railway Signal Mast / Gantry Image</span>
              </p>

              <div
                onClick={() => !loading && fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  handleAnalyzeFile(e.dataTransfer.files?.[0])
                }}
                className={`drop-zone p-8 text-center ${dragging ? 'active' : ''}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleAnalyzeFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-sm">
                  {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {loading ? 'Analyzing Railway Signal Aspect…' : 'Drop railway signal image or browse'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Detects Red, Single Yellow, Double Yellow (4-aspect), Green & Semaphore Stop/Proceed
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="enterprise-card p-5 space-y-4">
              <p className="section-title">
                <Camera className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Real-Time Railway Signal Camera</span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Point your camera at a railway colour-light or semaphore signal to classify its live aspect and cab advisory.
              </p>
              <div className="flex gap-2">
                {!isStreaming ? (
                  <button type="button" onClick={startCamera} className="btn-primary text-xs w-full">
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Railway Signal Camera</span>
                  </button>
                ) : (
                  <button type="button" onClick={stopCamera} className="btn-danger text-xs w-full">
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop Camera</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Calibration Card */}
          <div className="enterprise-card p-5 space-y-4">
            <p className="section-title">
              <Sliders className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Signal Detection Calibration</span>
            </p>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-600 dark:text-slate-400">Confidence Threshold</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">{Math.round(confidence * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.15"
                max="0.85"
                step="0.05"
                value={confidence}
                onChange={(e) => setConfidence(parseFloat(e.target.value))}
              />
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
                <span>Show Signal Aspect</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showConf} onChange={(e) => setShowConf(e.target.checked)} />
                <span>Show Confidence</span>
              </label>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-7 space-y-5">
          {mode === 'live' ? (
            <div className="enterprise-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="section-title">Live Railway Signal Viewport</span>
                {isStreaming && (
                  <span className="badge bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    {liveLatency} ms
                  </span>
                )}
              </div>
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 min-h-[280px] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full max-h-[420px] object-contain ${!isStreaming ? 'hidden' : ''}`}
                />
                <canvas
                  ref={overlayCanvasRef}
                  className={`absolute inset-0 w-full h-full max-h-[420px] object-contain pointer-events-none ${!isStreaming ? 'hidden' : ''}`}
                />
                {!isStreaming && (
                  <div className="text-center p-6 text-slate-400 space-y-2">
                    <CameraOff className="w-7 h-7 mx-auto opacity-70" />
                    <p className="text-xs">Click "Start Railway Signal Camera" to inspect live railway signals.</p>
                  </div>
                )}
              </div>
              {isStreaming && liveAlertMsg && (
                <div className={`p-3 rounded-lg border text-xs font-semibold ${
                  liveAlertLevel === 'danger'
                    ? STATE_BADGE_CLASSES.red
                    : liveAlertLevel === 'warning'
                    ? STATE_BADGE_CLASSES.yellow
                    : liveAlertLevel === 'clear'
                    ? STATE_BADGE_CLASSES.green
                    : STATE_BADGE_CLASSES.unknown
                }`}>
                  {liveAlertMsg}
                </div>
              )}
              {isStreaming && liveDetections.length > 0 && (
                <div className="space-y-2">
                  {liveDetections.map((d, i) => (
                    <div key={i} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">{d.display_name}</span>
                      <span className={`badge border ${STATE_BADGE_CLASSES[d.state] || STATE_BADGE_CLASSES.unknown}`}>
                        {d.state.replace('_', ' ').toUpperCase()} • {(d.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : result ? (
            <div className="enterprise-card p-5 space-y-4">
              <div className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
                result.alert_level === 'danger'
                  ? STATE_BADGE_CLASSES.red
                  : result.alert_level === 'warning'
                  ? STATE_BADGE_CLASSES.yellow
                  : result.alert_level === 'clear'
                  ? STATE_BADGE_CLASSES.green
                  : STATE_BADGE_CLASSES.unknown
              }`}>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {result.alert_level === 'clear' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  <span>{result.alert_message}</span>
                </div>
                <span className="font-mono text-[11px] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {result.processing_time}s
                </span>
              </div>

              {/* Railway Aspect Summary Strip */}
              <div className="grid grid-cols-5 gap-2 text-center font-mono">
                {[
                  { key: 'red', label: 'RED/STOP', cls: 'text-red-600 dark:text-red-400' },
                  { key: 'yellow', label: 'YELLOW', cls: 'text-amber-600 dark:text-amber-400' },
                  { key: 'double_yellow', label: '2x YELLOW', cls: 'text-amber-500 dark:text-amber-300' },
                  { key: 'green', label: 'GREEN/CLR', cls: 'text-emerald-600 dark:text-emerald-400' },
                  { key: 'semaphore', label: 'SEMAPHORE', cls: 'text-blue-600 dark:text-blue-400' },
                ].map((s) => (
                  <div key={s.key} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">{s.label}</span>
                    <span className={`text-base font-bold ${s.cls}`}>
                      {result.state_summary?.[s.key] ?? 0}
                    </span>
                  </div>
                ))}
              </div>

              {result.annotated_image && (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                  <img
                    src={`data:image/jpeg;base64,${result.annotated_image}`}
                    alt="Annotated railway signal detection"
                    className="w-full max-h-[420px] object-contain mx-auto"
                  />
                </div>
              )}

              <div className="space-y-2">
                <p className="section-title">Detected Railway Signal Aspects ({result.count})</p>
                {result.count === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No railway signals detected above {Math.round(confidence * 100)}% confidence.
                  </p>
                ) : (
                  result.detections.map((d, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3">
                        <RailwayAspectLamp activeState={d.state} />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">{d.display_name}</span>
                            <span className={`badge border ${STATE_BADGE_CLASSES[d.state] || STATE_BADGE_CLASSES.unknown}`}>
                              {d.state.replace('_', ' ').toUpperCase()}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{d.action}</p>
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs">
                        <div className="font-bold text-blue-600 dark:text-blue-400">Box {(d.confidence * 100).toFixed(1)}%</div>
                        {d.state_confidence > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">Aspect {(d.state_confidence * 100).toFixed(0)}%</div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="enterprise-card p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 flex items-center justify-center text-blue-600 dark:text-blue-400 mx-auto">
                <CircleDot className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Railway Signal AI Ready
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Upload a railway colour-light (Red, Yellow, Double Yellow, Green) or Semaphore signal image, or switch to Live Camera, to recognize track signal aspects.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
