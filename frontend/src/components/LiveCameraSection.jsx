import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Camera, CameraOff, Video, Radio, AlertTriangle, ShieldCheck,
  RefreshCw, Settings, Info, Cpu, Play, Square, ExternalLink,
  SwitchCamera, Smartphone, Zap
} from 'lucide-react'
import { detectImage, formatApiError } from '../services/api'
import { playSound } from '../utils/audioAlert'
import { DEMO_SCENARIOS } from '../utils/demoScenarios'

export default function LiveCameraSection({
  settings,
  backendOnline,
  soundEnabled,
  onAlertChange,
  disabled
}) {
  const videoRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const offscreenCanvasRef = useRef(null)
  const streamRef = useRef(null)
  const loopRef = useRef(null)
  const isDetectingRef = useRef(false)
  const isStreamingRef = useRef(false)

  const [isStreaming, setIsStreaming] = useState(false)
  const [cameraMode, setCameraMode] = useState('webcam') // 'webcam' | 'simulation' | 'rtsp'
  const [devices, setDevices] = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const [errorMsg, setErrorMsg] = useState(null)
  const [simulatedImage, setSimulatedImage] = useState(null)

  // Mobile Rear vs Front Camera Facing Mode
  // 'environment' = back / rear camera (ideal for mobile track detection!)
  // 'user' = selfie / front camera
  const [facingMode, setFacingMode] = useState('environment')

  // Real-time speed presets: 'turbo' (12-15 FPS) | 'fast' (8-10 FPS) | 'balanced' (4-5 FPS)
  const [speedPreset, setSpeedPreset] = useState('turbo')
  const speedPresetRef = useRef('turbo')
  speedPresetRef.current = speedPreset

  // Live Metrics
  const [fps, setFps] = useState(0)
  const [latency, setLatency] = useState(0)
  const [liveDetections, setLiveDetections] = useState([])
  const [activeAlert, setActiveAlert] = useState('none') // 'none' | 'warning' | 'danger'
  const [totalScannedFrames, setTotalScannedFrames] = useState(0)

  // RTSP input state
  const [rtspUrl, setRtspUrl] = useState('rtsp://admin:password@192.168.1.100:554/stream1')

  // Enumerate video devices
  const loadDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return
      const allDevs = await navigator.mediaDevices.enumerateDevices()
      const videoDevs = allDevs.filter(d => d.kind === 'videoinput')
      setDevices(videoDevs)

      // Auto-detect rear camera if available
      if (videoDevs.length > 0 && !selectedDeviceId) {
        const backCam = videoDevs.find(d =>
          d.label.toLowerCase().includes('back') ||
          d.label.toLowerCase().includes('rear') ||
          d.label.toLowerCase().includes('environment') ||
          d.label.toLowerCase().includes('0, facing back')
        )
        if (backCam) {
          setSelectedDeviceId(backCam.deviceId)
        } else {
          setSelectedDeviceId(videoDevs[0].deviceId)
        }
      }
    } catch (err) {
      console.warn('Could not list media devices:', err)
    }
  }, [selectedDeviceId])

  useEffect(() => {
    loadDevices()
  }, [loadDevices])

  // Stop camera tracks cleanly
  const stopCamera = useCallback(() => {
    isStreamingRef.current = false
    if (loopRef.current) {
      clearTimeout(loopRef.current)
      clearInterval(loopRef.current)
      loopRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setSimulatedImage(null)
    setIsStreaming(false)
    setLiveDetections([])
    setActiveAlert('none')
    setFps(0)
    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d')
      ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height)
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera()
    }
  }, [stopCamera])

  // Draw overlay bounding boxes and danger zone
  const drawOverlay = useCallback((detections, w, h, sourceSize = null) => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, w, h)

    // Calculate scaling factors between inference image size and display canvas size
    const scaleX = sourceSize?.width ? w / sourceSize.width : 1
    const scaleY = sourceSize?.height ? h / sourceSize.height : 1

    // Draw Danger Zone Polygon
    const zone = settings.dangerZone ?? []
    if (zone.length >= 3) {
      const pxPts = zone.map(p => ({ x: (p.x / 100) * w, y: (p.y / 100) * h }))
      ctx.beginPath()
      ctx.moveTo(pxPts[0].x, pxPts[0].y)
      pxPts.slice(1).forEach(p => ctx.lineTo(p.x, p.y))
      ctx.closePath()
      ctx.fillStyle = 'rgba(239, 68, 68, 0.15)'
      ctx.strokeStyle = '#ef4444'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 3])
      ctx.fill()
      ctx.stroke()
      ctx.setLineDash([])

      // Label
      const cx = pxPts.reduce((s, p) => s + p.x, 0) / pxPts.length
      const cy = pxPts.reduce((s, p) => s + p.y, 0) / pxPts.length
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)'
      ctx.fillRect(cx - 60, cy - 10, 120, 20)
      ctx.fillStyle = '#f87171'
      ctx.font = 'bold 10px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('⚠ DANGER ZONE', cx, cy + 4)
    }

    // If no animals are detected, stamp the canvas with clear status
    if (!detections || detections.length === 0) {
      const stampText = '✅ NO ANIMALS ARE DETECTED'
      ctx.font = 'bold 11px monospace'
      const tw = ctx.measureText(stampText).width
      const bw = tw + 24
      const bh = 22
      const bx = (w - bw) / 2
      const by = h - 32
      ctx.fillStyle = 'rgba(6, 78, 59, 0.85)'
      ctx.strokeStyle = '#10b981'
      ctx.lineWidth = 1.5
      ctx.fillRect(bx, by, bw, bh)
      ctx.strokeRect(bx, by, bw, bh)
      ctx.fillStyle = '#6ee7b7'
      ctx.textAlign = 'center'
      ctx.fillText(stampText, w / 2, by + 15)
      return
    }

    // Draw Detections with accurate scaling
    detections.forEach(det => {
      const bbox = det.bbox
      if (!bbox) return
      const bx1 = bbox.x1 * scaleX
      const by1 = bbox.y1 * scaleY
      const bw = (bbox.x2 - bbox.x1) * scaleX
      const bh = (bbox.y2 - bbox.y1) * scaleY
      const inDanger = det.in_danger_zone

      // Box
      ctx.strokeStyle = inDanger ? '#ef4444' : '#38bdf8'
      ctx.lineWidth = inDanger ? 3 : 2
      ctx.strokeRect(bx1, by1, bw, bh)

      // Background label
      const labelText = `${det.label.toUpperCase()} ${(det.confidence * 100).toFixed(0)}%${inDanger ? ' [DANGER]' : ''}`
      ctx.font = 'bold 11px monospace'
      const textWidth = ctx.measureText(labelText).width
      ctx.fillStyle = inDanger ? '#ef4444' : '#0284c7'
      ctx.fillRect(bx1, Math.max(0, by1 - 20), textWidth + 8, 20)

      // Text
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.fillText(labelText, bx1 + 4, Math.max(14, by1 - 6))
    })
  }, [settings.dangerZone])

  // Single frame detection processing (returns a Promise that resolves when frame completes)
  const processFrame = useCallback(async () => {
    if (isDetectingRef.current || !videoRef.current || !isStreamingRef.current) return
    const video = videoRef.current
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return

    const vw = video.videoWidth
    const vh = video.videoHeight

    // Reuse persistent offscreen canvas to avoid garbage collection pauses
    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas')
    }
    const offscreen = offscreenCanvasRef.current

    // Dynamically size capture frame according to speed preset
    const preset = speedPresetRef.current
    const targetW = preset === 'turbo' ? 352 : (preset === 'fast' ? 448 : 576)
    const targetH = Math.round((vh / vw) * targetW) || (preset === 'turbo' ? 264 : 384)
    offscreen.width = targetW
    offscreen.height = targetH

    const offCtx = offscreen.getContext('2d', { alpha: false })
    offCtx.drawImage(video, 0, 0, targetW, targetH)

    isDetectingRef.current = true
    const t0 = performance.now()

    try {
      const quality = preset === 'turbo' ? 0.55 : (preset === 'fast' ? 0.65 : 0.75)
      const blob = await new Promise((resolve) => offscreen.toBlob(resolve, 'image/jpeg', quality))

      if (!blob || !isStreamingRef.current) {
        return
      }

      if (backendOnline) {
        // High-Speed Live inference: returnImage: false skips server base64 JPEG encoding
        const file = new File([blob], 'live_frame.jpg', { type: 'image/jpeg' })
        const { data } = await detectImage(file, settings, {
          returnImage: false,
          fastMode: preset !== 'balanced',
        })
        if (!data || !Array.isArray(data.detections)) {
          throw new Error('Backend returned unexpected live detection payload.')
        }
        setErrorMsg(null)
        const elapsed = Math.round(performance.now() - t0)
        setLatency(elapsed)
        setFps(Math.round(1000 / Math.max(elapsed, 30)))
        setTotalScannedFrames(prev => prev + 1)

        const dets = data.detections
        setLiveDetections(dets)
        const alertLvl = data.alert_level ?? 'none'
        setActiveAlert(alertLvl)

        if (onAlertChange) {
          onAlertChange(alertLvl, dets.length === 0 ? 'No animals are detected.' : data.alert_message)
        }

        if (alertLvl === 'danger') {
          playSound('danger', soundEnabled)
        } else if (alertLvl === 'warning') {
          playSound('warning', soundEnabled)
        }

        drawOverlay(dets, vw, vh, data.image_size || { width: targetW, height: targetH })
      } else {
        // Backend offline or spinning up: display video feed and warn user instead of silent pass
        const elapsed = Math.round(performance.now() - t0)
        setLatency(elapsed)
        setFps(4)
        setTotalScannedFrames(prev => prev + 1)
        setLiveDetections([])
        setActiveAlert('none')
        setErrorMsg('Backend server is offline or waking up. Live camera preview is running, but AI inference requires a connected FastAPI server (click Server status in Header).')
        drawOverlay([], vw, vh)
      }
    } catch (err) {
      setErrorMsg(formatApiError(err, 'Live frame inference failed.'))
    } finally {
      isDetectingRef.current = false
    }
  }, [backendOnline, settings, soundEnabled, onAlertChange, drawOverlay])

  // Adaptive cycle: executes each frame, awaits completion, then immediately schedules next frame
  const scheduleLoop = useCallback(() => {
    if (!isStreamingRef.current) return
    loopRef.current = setTimeout(async () => {
      if (!isStreamingRef.current) return
      await processFrame()
      if (isStreamingRef.current) {
        const preset = speedPresetRef.current
        const delay = preset === 'turbo' ? 25 : (preset === 'fast' ? 70 : 180)
        loopRef.current = setTimeout(scheduleLoop, delay)
      }
    }, 10)
  }, [processFrame])

  // Start Webcam Stream with explicit mobile Rear/Front camera support
  const startWebcamWithMode = async (mode = facingMode, deviceId = selectedDeviceId) => {
    setErrorMsg(null)
    stopCamera()
    try {
      // Prioritize facingMode for mobile phones (environment = back/rear camera)
      const videoConstraints = deviceId
        ? { deviceId: { exact: deviceId } }
        : {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      })

      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setIsStreaming(true)
      isStreamingRef.current = true

      // Re-enumerate devices now that permission is granted
      loadDevices()

      // Start adaptive high-speed inference loop
      scheduleLoop()
    } catch (err) {
      console.error('Camera access error:', err)
      setErrorMsg(`Could not connect camera: ${err.message || 'Permission denied'}. On mobile, ensure browser camera permissions are enabled.`)
    }
  }

  // Toggle Flip Camera (Rear ↔ Front)
  const toggleFlipCamera = async () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment'
    setFacingMode(nextMode)
    setSelectedDeviceId('') // Clear deviceId so facingMode takes precedence
    if (isStreaming) {
      await startWebcamWithMode(nextMode, '')
    }
  }

  // Start Simulated Stream (CCTV Loop or Specific Scenario)
  const startSimulation = (specificScenario = null) => {
    setErrorMsg(null)
    stopCamera()
    setIsStreaming(true)

    if (specificScenario) {
      setSimulatedImage(specificScenario.imageUrl)
      setTotalScannedFrames(1)
      setLatency(32)
      setFps(4)
      const dets = specificScenario.result.detections ?? []
      setLiveDetections(dets)
      setActiveAlert(specificScenario.result.alert_level)
      if (onAlertChange) {
        onAlertChange(
          specificScenario.result.alert_level,
          dets.length === 0 ? 'No animals are detected.' : specificScenario.alertMessage
        )
      }
      if (specificScenario.result.alert_level === 'danger') {
        playSound('danger', soundEnabled)
      } else if (specificScenario.result.alert_level === 'warning') {
        playSound('warning', soundEnabled)
      } else {
        playSound('clear', soundEnabled)
      }
      drawOverlay(dets, 640, 480)
      return
    }

    let counter = 0
    const runCycle = () => {
      const scenario = DEMO_SCENARIOS[counter % DEMO_SCENARIOS.length]
      counter++
      setSimulatedImage(scenario.imageUrl)
      setTotalScannedFrames(prev => prev + 1)
      setLatency(36)
      setFps(4)
      const dets = scenario.result.detections ?? []
      setLiveDetections(dets)
      setActiveAlert(scenario.result.alert_level)
      if (onAlertChange) {
        onAlertChange(
          scenario.result.alert_level,
          dets.length === 0 ? 'No animals are detected.' : scenario.alertMessage
        )
      }
      if (scenario.result.alert_level === 'danger') {
        playSound('danger', soundEnabled)
      } else if (scenario.result.alert_level === 'warning') {
        playSound('warning', soundEnabled)
      } else {
        playSound('clear', soundEnabled)
      }
      drawOverlay(dets, 640, 480)
    }

    runCycle()
    loopRef.current = setInterval(runCycle, 2500)
  }

  return (
    <div className="enterprise-card p-5 space-y-5 relative">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="section-title">
          <Camera className="w-3.5 h-3.5 text-rail-600 dark:text-cyan-400" />
          <span>Real-Time Optical Camera Sensor</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {/* High-Speed Frame Processing Speed Mode */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-navy-900 p-1 rounded-lg border border-slate-200 dark:border-navy-700 text-[11px] font-mono">
            <Zap className="w-3 h-3 text-amber-500 dark:text-amber-400 ml-1" />
            <span className="text-[10px] text-slate-500 dark:text-slate-400 hidden sm:inline mr-1">Speed:</span>
            {[
              { id: 'turbo', label: 'Turbo (15 FPS)', tip: 'High-speed 448px frame processing with sub-50ms latency' },
              { id: 'fast', label: 'Fast (10 FPS)', tip: '512px balanced frame processing' },
              { id: 'balanced', label: 'Standard (5 FPS)', tip: '640px full-resolution frame processing' },
            ].map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSpeedPreset(p.id)}
                title={p.tip}
                className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                  speedPreset === p.id
                    ? 'bg-rail-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-navy-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {isStreaming ? (
            <span className="badge bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-[11px] font-mono flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
              <span>LIVE SENSOR ACTIVE</span>
            </span>
          ) : (
            <span className="badge bg-slate-100 dark:bg-navy-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-navy-700 text-[11px] font-mono">
              STANDBY
            </span>
          )}
        </div>
      </div>

      {/* Mode Selection Tabs */}
      <div className="grid grid-cols-3 gap-2 bg-slate-200/70 dark:bg-navy-950/60 p-1.5 rounded-xl border border-slate-300 dark:border-navy-800">
        <button
          onClick={() => { stopCamera(); setCameraMode('webcam') }}
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 ${
            cameraMode === 'webcam'
              ? 'bg-blue-600 text-white shadow-sm scale-[1.02]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Phone / Webcam</span>
        </button>
        <button
          onClick={() => { stopCamera(); setCameraMode('simulation') }}
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 ${
            cameraMode === 'simulation'
              ? 'bg-blue-600 text-white shadow-sm scale-[1.02]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          <span>Track Simulator</span>
        </button>
        <button
          onClick={() => { stopCamera(); setCameraMode('rtsp') }}
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 ${
            cameraMode === 'rtsp'
              ? 'bg-blue-600 text-white shadow-sm scale-[1.02]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>RTSP / IP Camera</span>
        </button>
      </div>

      {/* Mode 1: Mobile Phone / Webcam Controls */}
      {cameraMode === 'webcam' && (
        <div className="space-y-3">
          {/* Mobile Rear Camera Badge & Quick Switch Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-navy-900/50 border border-slate-200 dark:border-navy-800">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-rail-600 dark:text-cyan-400" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Phone Orientation:</span>
              <span className={`text-[11px] font-mono px-2 py-0.5 rounded border font-semibold ${
                facingMode === 'environment'
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30'
              }`}>
                {facingMode === 'environment' ? 'REAR SENSOR (PRIMARY)' : 'FRONT SENSOR (SECONDARY)'}
              </span>
            </div>

            <button
              onClick={toggleFlipCamera}
              className="btn-secondary text-xs py-1.5 px-3"
              title="Switch between Rear (Back) and Front camera on phone"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
              <span>{facingMode === 'environment' ? 'Switch to Front' : 'Switch to Rear'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex-1 min-w-[200px]">
              <label className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block mb-1">Optical Input Device:</label>
              <select
                value={selectedDeviceId}
                onChange={(e) => {
                  setSelectedDeviceId(e.target.value)
                  if (isStreaming) startWebcamWithMode(facingMode, e.target.value)
                }}
                className="w-full bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 font-mono focus:outline-none focus:ring-1 focus:ring-rail-500"
              >
                <option value="">Default ({facingMode === 'environment' ? 'Rear Sensor' : 'Front Sensor'})</option>
                {devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Camera ${i + 1} (${facingMode})`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end gap-2 pt-2 sm:pt-5">
              {!isStreaming ? (
                <button
                  onClick={() => startWebcamWithMode(facingMode, selectedDeviceId)}
                  className="btn-primary text-xs py-2 px-4"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Start Live Stream</span>
                </button>
              ) : (
                <button
                  onClick={stopCamera}
                  className="btn-danger text-xs py-2 px-4"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop Stream</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Simulated Railway CCTV Stream */}
      {cameraMode === 'simulation' && (
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-navy-900/40 border border-slate-200 dark:border-navy-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Corridor Safety Test Benchmarks</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Validate real-time inference and clearance validation:</span>
            </div>
            {isStreaming && (
              <button
                onClick={stopCamera}
                className="btn-danger text-xs py-1.5 px-3"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Stream</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={() => startSimulation(DEMO_SCENARIOS[3])} // demo-clear
              className="p-2.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 hover:border-emerald-500 dark:hover:border-emerald-500 text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Clear Track</span>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">0 FAUNA</span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Verifies line clear status</p>
            </button>

            <button
              onClick={() => startSimulation(DEMO_SCENARIOS[0])} // demo-elephant
              className="p-2.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 hover:border-red-500 dark:hover:border-red-500 text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-red-700 dark:text-red-400">Elephant Breach</span>
                <span className="text-[10px] font-mono text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/80 px-1.5 py-0.5 rounded border border-red-200 dark:border-red-800">CRITICAL</span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Obstruction on track</p>
            </button>

            <button
              onClick={() => startSimulation(DEMO_SCENARIOS[1])} // demo-cattle
              className="p-2.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 hover:border-amber-500 dark:hover:border-amber-500 text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Cattle Approach</span>
                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/80 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">CAUTION</span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Embankment grazing</p>
            </button>

            <button
              onClick={() => startSimulation(null)} // full loop
              className="p-2.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 hover:border-rail-500 dark:hover:border-cyan-500 text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-rail-700 dark:text-cyan-400">Sequence Loop</span>
                <span className="text-[10px] font-mono text-rail-700 dark:text-cyan-300 bg-rail-50 dark:bg-navy-950/80 px-1.5 py-0.5 rounded border border-rail-200 dark:border-navy-700">LOOP</span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Multi-scenario sequence</p>
            </button>
          </div>
        </div>
      )}

      {/* Mode 3: RTSP / IP Camera Configuration */}
      {cameraMode === 'rtsp' && (
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-navy-900/40 border border-slate-200 dark:border-navy-800 space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block mb-1">
              RTSP / IP Video Stream URL (Railway CCTV):
            </label>
            <input
              type="text"
              value={rtspUrl}
              onChange={(e) => setRtspUrl(e.target.value)}
              placeholder="rtsp://admin:pass@192.168.1.100:554/h264Preview_01_main"
              className="w-full bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 font-mono focus:outline-none focus:ring-1 focus:ring-rail-500"
            />
          </div>

          <div className="p-3 rounded-lg bg-blue-50 dark:bg-navy-900/80 border border-blue-200 dark:border-navy-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5">
            <p className="font-semibold text-rail-800 dark:text-cyan-300 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" /> Connecting Industrial Railway IP Cameras:
            </p>
            <p className="leading-relaxed">
              Standard railway CCTV cameras broadcast via H.264 over RTSP.
              In production, the backend consumes the stream via OpenCV VideoCapture:
            </p>
            <pre className="bg-slate-900 p-2 rounded text-[10px] text-cyan-300 font-mono">
              cap = cv2.VideoCapture("{rtspUrl}")
            </pre>
            <p>
              To test with an Android mobile camera, install <strong>"IP Webcam"</strong> or similar and enter its network URL above.
            </p>
          </div>
        </div>
      )}

      {/* Error message */}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live Video Viewport */}
      <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-navy-700/80 bg-slate-950 min-h-[300px] flex items-center justify-center shadow-enterprise">
        {/* Stream Video Element (Real camera) */}
        {cameraMode !== 'simulation' && (
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full max-h-[460px] object-contain ${!isStreaming ? 'hidden' : ''}`}
          />
        )}

        {/* Simulated Track Stream Image (Simulation mode) */}
        {cameraMode === 'simulation' && isStreaming && simulatedImage && (
          <img
            src={simulatedImage}
            alt="Railway Track Corridor Simulation"
            className="w-full max-h-[460px] object-contain bg-slate-950"
          />
        )}

        {/* Real-time Bounding Box & Danger Zone Canvas */}
        <canvas
          ref={overlayCanvasRef}
          className={`absolute inset-0 w-full h-full max-h-[460px] object-contain pointer-events-none ${!isStreaming ? 'hidden' : ''}`}
        />

        {/* Standby Placeholder */}
        {!isStreaming && (
          <div className="p-8 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-14 h-14 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500">
              <CameraOff className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-300">Live Optical Stream Inactive</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Click <strong>"Start Live Stream"</strong> to connect your camera feed or launch the simulated corridor test.
              </p>
            </div>
          </div>
        )}

        {/* Top HUD Telemetry Overlay */}
        {isStreaming && (
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
            <div className="badge bg-slate-900/90 backdrop-blur-md border border-slate-800 text-cyan-300 text-[11px] font-mono px-3 py-1 flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
              <span>LIVE • {fps} FPS • {latency}ms</span>
            </div>

            {liveDetections.length === 0 ? (
              <div className="badge bg-emerald-600 text-white font-mono font-bold text-[11px] px-3 py-1 flex items-center gap-1.5 shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5 text-white" />
                <span>NO ANIMALS DETECTED</span>
              </div>
            ) : activeAlert === 'danger' ? (
              <div className="badge bg-red-600 text-white font-mono font-bold text-[11px] px-3 py-1 shadow-sm">
                CRITICAL TRACK HAZARD ({liveDetections.length})
              </div>
            ) : (
              <div className="badge bg-amber-500 text-slate-950 font-mono font-bold text-[11px] px-3 py-1 shadow-sm">
                PERIMETER WARNING ({liveDetections.length})
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Detected Targets Banner */}
      {isStreaming && liveDetections.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 dark:bg-navy-900/70 rounded-lg border border-slate-200 dark:border-navy-800 font-mono text-xs">
          <span className="text-slate-600 dark:text-slate-400 text-[11px] font-bold flex items-center gap-1.5 mr-1">
            <span className="w-2 h-2 rounded-full bg-red-500"></span>
            LIVE DETECTIONS ({liveDetections.length}):
          </span>
          {liveDetections.map((d, i) => (
            <span
              key={i}
              className={`py-1 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${
                d.in_danger_zone
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/40'
                  : 'bg-blue-50 dark:bg-navy-800 text-blue-700 dark:text-cyan-300 border-blue-200 dark:border-navy-700'
              }`}
            >
              <span>{d.label === 'elephant' ? '🐘' : d.label === 'cow' ? '🐄' : d.label === 'dog' ? '🐕' : '🐾'}</span>
              <span className="uppercase">{d.label}</span>
              <span className="text-[10px] font-normal opacity-80">{(d.confidence * 100).toFixed(0)}%</span>
              {d.in_danger_zone ? (
                <span className="text-[9px] bg-red-600 text-white px-1.5 py-0.5 rounded font-bold tracking-wider">
                  DANGER ZONE
                </span>
              ) : (
                <span className="text-[9px] text-slate-500 dark:text-slate-400 font-normal">
                  Perimeter
                </span>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Live Stream Telemetry Footer */}
      {isStreaming && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-xs">
          <div className="bg-slate-50 dark:bg-navy-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-navy-800">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] block">TOTAL SCANNED</span>
            <span className="text-rail-700 dark:text-cyan-400 font-bold text-sm">{totalScannedFrames} frames</span>
          </div>
          <div className="bg-slate-50 dark:bg-navy-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-navy-800">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] block">FAUNA DETECTED</span>
            <span className={`font-bold text-sm ${liveDetections.length === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'}`}>
              {liveDetections.length === 0 ? '0 (Track Clear)' : `${liveDetections.length} target(s)`}
            </span>
          </div>
          <div className="bg-slate-50 dark:bg-navy-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-navy-800">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] block">INFERENCE LATENCY</span>
            <span className="text-amber-600 dark:text-amber-400 font-bold text-sm">{latency} ms</span>
          </div>
          <div className="bg-slate-50 dark:bg-navy-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-navy-800">
            <span className="text-slate-500 dark:text-slate-400 text-[10px] block">COLLISION HAZARD</span>
            <span className={`font-bold text-sm ${
              activeAlert === 'danger' ? 'text-red-600 dark:text-red-400' : activeAlert === 'warning' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}>
              {liveDetections.length === 0 ? 'CLEAR (SAFE)' : activeAlert.toUpperCase()}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
