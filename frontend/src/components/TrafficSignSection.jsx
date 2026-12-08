import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Signpost, Upload, Camera, CameraOff, Play, Square, AlertTriangle,
  CheckCircle2, ShieldAlert, Clock, Sliders, Image as ImageIcon, RefreshCw
} from 'lucide-react'
import { detectTrafficSignImage, formatApiError } from '../services/api'
import { prepareCameraImageForUpload } from '../utils/imagePrep'
import { playSound } from '../utils/audioAlert'

const CATEGORY_STYLES = {
  Regulatory:    'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60',
  Warning:       'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  Mandatory:     'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60',
  Informational: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  General:       'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
}

const SUPPORTED_RAIL_SIGNS = [
  'Whistle Board (W / W/L)',
  'Speed Restriction Board',
  'Caution Indicator (TSR)',
  'Stop Dead / Engineering Stop',
  'Termination (T/P · T/G · T)',
  'Level Crossing / Crossbuck',
  'Sigma Sighting Board',
  'OHE 25kV Traction Caution',
]

export default function TrafficSignSection({ backendOnline, soundEnabled = true }) {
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
      const { data } = await detectTrafficSignImage(
        prepared,
        { confidence, showLabels, showConf },
        { returnImage: true, fastMode: false }
      )
      setResult(data)
      if (soundEnabled && data.count > 0) {
        playSound(data.alert_level === 'danger' ? 'danger' : 'warning', true)
      }
    } catch (err) {
      setError(formatApiError(err, 'Railway sign detection failed.'))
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
      const stroke = d.severity === 'danger' ? '#ef4444' : d.severity === 'warning' ? '#f59e0b' : '#2563eb'

      ctx.strokeStyle = stroke
      ctx.lineWidth = 3
      ctx.strokeRect(x, y, bw, bh)

      const txt = `${d.display_name} ${(d.confidence * 100).toFixed(0)}%`
      ctx.font = 'bold 12px monospace'
      const tw = ctx.measureText(txt).width
      const ty = Math.max(22, y)
      ctx.fillStyle = stroke
      ctx.fillRect(x, ty - 22, tw + 10, 22)
      ctx.fillStyle = '#ffffff'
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
      const file = new File([blob], 'railway_sign_frame.jpg', { type: 'image/jpeg' })
      const { data } = await detectTrafficSignImage(
        file,
        { confidence, showLabels, showConf },
        { returnImage: false, fastMode: true }
      )
      setError(null)
      setLiveLatency(Math.round(performance.now() - t0))
      const dets = data.detections ?? []
      setLiveDetections(dets)
      setLiveAlertMsg(data.alert_message || '')
      drawLiveOverlay(dets, vw, vh, data.image_size || { width: targetW, height: targetH })
    } catch (err) {
      setError(formatApiError(err, 'Live railway sign inference error'))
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

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Module Header */}
      <div className="enterprise-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-600 flex items-center justify-center text-white shadow-sm flex-shrink-0">
            <Signpost className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                Railway Trackside Module 01
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Custom-Trained YOLOv8 Railway Sign Model (8 Classes)
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1">
              AI Railway Trackside Sign Detection & Recognition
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
          <span>Backend server is connecting or offline. Start the FastAPI server (or verify endpoint in header) to run Railway Sign AI inference.</span>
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
                <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Upload Railway Corridor / Sign Board</span>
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
                <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-sm">
                  {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {loading ? 'Running Railway Sign AI…' : 'Drop railway sign image or browse'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Trained on Indian Railways & standard rail trackside boards
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="enterprise-card p-5 space-y-4">
              <p className="section-title">
                <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Real-Time Railway Sign Camera</span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Stream your webcam or mobile camera to detect railway boards (W/L, Speed Limits, Stop, TSR Caution, Termination, Level Crossing) in real time.
              </p>
              <div className="flex gap-2">
                {!isStreaming ? (
                  <button type="button" onClick={startCamera} className="btn-primary text-xs w-full">
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Railway Sign Camera</span>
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

          {/* Threshold & Supported Signs */}
          <div className="enterprise-card p-5 space-y-4">
            <p className="section-title">
              <Sliders className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Recognition Calibration</span>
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
                <span>Show Sign Labels</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showConf} onChange={(e) => setShowConf(e.target.checked)} />
                <span>Show Confidence</span>
              </label>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase mb-2">
                Trained Railway Sign Classes
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_RAIL_SIGNS.map((s) => (
                  <span key={s} className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-7 space-y-5">
          {mode === 'live' ? (
            <div className="enterprise-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="section-title">Live Railway Sign Viewport</span>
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
                    <p className="text-xs">Click "Start Railway Sign Camera" to scan live trackside boards.</p>
                  </div>
                )}
              </div>
              {isStreaming && liveAlertMsg && (
                <p className="text-xs font-mono text-slate-700 dark:text-slate-300">{liveAlertMsg}</p>
              )}
              {isStreaming && liveDetections.length > 0 && (
                <div className="space-y-2">
                  {liveDetections.map((d, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">{d.display_name}</span>
                        <span className="ml-2 text-slate-500 dark:text-slate-400">— {d.advisory}</span>
                      </div>
                      <span className={`badge border ${CATEGORY_STYLES[d.category] || CATEGORY_STYLES.General}`}>
                        {d.category} • {(d.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : result ? (
            <div className="enterprise-card p-5 space-y-4">
              <div className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
                result.count === 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                  : result.alert_level === 'danger'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60 text-red-800 dark:text-red-300'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
              }`}>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {result.count === 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  <span>{result.alert_message}</span>
                </div>
                <span className="font-mono text-[11px] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {result.processing_time}s
                </span>
              </div>

              {result.annotated_image && (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                  <img
                    src={`data:image/jpeg;base64,${result.annotated_image}`}
                    alt="Annotated railway sign detection"
                    className="w-full max-h-[420px] object-contain mx-auto"
                  />
                </div>
              )}

              <div className="space-y-2">
                <p className="section-title">
                  Recognized Railway Signs ({result.count})
                </p>
                {result.count === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No railway signs exceeded the {Math.round(confidence * 100)}% confidence threshold. Try lowering confidence or uploading a railway trackside sign (W/L, Speed Limit, TSR Caution, Termination, Stop, Sigma, Level Crossing, OHE).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {result.detections.map((d, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">{d.display_name}</span>
                            <span className={`badge border ${CATEGORY_STYLES[d.category] || CATEGORY_STYLES.General}`}>
                              {d.category}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{d.advisory}</p>
                        </div>
                        <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                          {(d.confidence * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="enterprise-card p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900/60 flex items-center justify-center text-amber-600 dark:text-amber-400 mx-auto">
                <Signpost className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Railway Trackside Sign AI Ready
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Upload a railway corridor image or trackside board (Whistle W/L, Speed Limit, TSR Caution, Stop Board, Termination T/P·T/G, Level Crossing, Sigma, or 25kV OHE), or switch to Live Camera.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
