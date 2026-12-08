import { useRef, useEffect, useState } from 'react'
import { MapPin, RotateCcw, Trash2, Check, Crosshair, HelpCircle, Layers } from 'lucide-react'

const DEFAULT_ZONE = [
  { x: 0,   y: 35 },
  { x: 100, y: 35 },
  { x: 100, y: 65 },
  { x: 0,   y: 65 },
]

const WIDE_ZONE = [
  { x: 0,   y: 20 },
  { x: 100, y: 20 },
  { x: 100, y: 80 },
  { x: 0,   y: 80 },
]

const NARROW_ZONE = [
  { x: 0,   y: 42 },
  { x: 100, y: 42 },
  { x: 100, y: 58 },
  { x: 0,   y: 58 },
]

export default function DangerZoneConfig({ imagePreviewUrl, dangerZone, onZoneChange, disabled }) {
  const canvasRef   = useRef(null)
  const imageRef    = useRef(null)
  const [drawing, setDrawing] = useState(false)
  const [localPts, setLocalPts] = useState(dangerZone ?? DEFAULT_ZONE)
  const [imgLoaded, setImgLoaded] = useState(false)
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setImgLoaded(false)
    setImgError(false)
  }, [imagePreviewUrl])

  // Sync external zone
  useEffect(() => {
    setLocalPts(dangerZone ?? DEFAULT_ZONE)
  }, [dangerZone])

  // Redraw canvas whenever points or image change
  useEffect(() => {
    if (!imgLoaded) return
    drawCanvas()
  }, [localPts, imgLoaded, drawing])

  const drawCanvas = () => {
    const canvas = canvasRef.current
    const img    = imageRef.current
    if (!canvas || !img) return
    const ctx = canvas.getContext('2d')
    canvas.width  = img.clientWidth
    canvas.height = img.clientHeight
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (localPts.length < 2) return
    const w = canvas.width
    const h = canvas.height

    const pxPts = localPts.map((p) => ({ x: (p.x / 100) * w, y: (p.y / 100) * h }))

    // Draw polygon fill with neon gradient feel
    ctx.beginPath()
    ctx.moveTo(pxPts[0].x, pxPts[0].y)
    pxPts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y))
    ctx.closePath()

    // Semi-transparent danger zone overlay
    ctx.fillStyle = 'rgba(239, 68, 68, 0.22)'
    ctx.strokeStyle = '#ef4444'
    ctx.lineWidth = 2.5
    ctx.setLineDash([8, 4])
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([]) // Reset dash

    // Draw glowing vertices
    pxPts.forEach((p, i) => {
      // Glow circle
      ctx.beginPath()
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(239, 68, 68, 0.4)'
      ctx.fill()

      // Vertex pin
      ctx.beginPath()
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2)
      ctx.fillStyle = '#ef4444'
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()

      // Node number label
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 9px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(`${i + 1}`, p.x, p.y - 8)
    })

    // Central Danger Corridor HUD Label
    if (localPts.length >= 3) {
      const cx = pxPts.reduce((s, p) => s + p.x, 0) / pxPts.length
      const cy = pxPts.reduce((s, p) => s + p.y, 0) / pxPts.length

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
      ctx.strokeStyle = '#ef4444'
      ctx.lineWidth = 1
      const textWidth = 140
      ctx.fillRect(cx - textWidth / 2, cy - 12, textWidth, 24)
      ctx.strokeRect(cx - textWidth / 2, cy - 12, textWidth, 24)

      ctx.fillStyle = '#f87171'
      ctx.font = 'bold 10px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('⚠ DANGER PERIMETER', cx, cy)
    }
  }

  const handleCanvasClick = (e) => {
    if (!drawing || disabled) return
    const canvas = canvasRef.current
    const rect   = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width)  * 100
    const y = ((e.clientY - rect.top)  / rect.height) * 100
    const newPts = [...localPts, { x: +x.toFixed(1), y: +y.toFixed(1) }]
    setLocalPts(newPts)
  }

  const commitZone = () => {
    setDrawing(false)
    onZoneChange(localPts)
  }

  const applyPreset = (zone) => {
    setLocalPts(zone)
    onZoneChange(zone)
    setDrawing(false)
  }

  const clearZone = () => {
    setLocalPts([])
    onZoneChange([])
    setDrawing(false)
  }

  return (
    <div className="enterprise-card p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Spatial Geometry
          </p>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Track Clearance & Danger Zone Envelope
          </p>
        </div>
        <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
          {localPts.length} Node{localPts.length !== 1 ? 's' : ''} Active
        </span>
      </div>

      {imagePreviewUrl ? (
        <div className="space-y-3">
          {/* Preset Buttons */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset(DEFAULT_ZONE)}
              disabled={disabled || drawing}
              className="py-1 px-2 rounded text-xs font-mono bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors text-center"
            >
              Center Track (Std)
            </button>
            <button
              type="button"
              onClick={() => applyPreset(WIDE_ZONE)}
              disabled={disabled || drawing}
              className="py-1 px-2 rounded text-xs font-mono bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors text-center"
            >
              Wide Corridor
            </button>
            <button
              type="button"
              onClick={() => applyPreset(NARROW_ZONE)}
              disabled={disabled || drawing}
              className="py-1 px-2 rounded text-xs font-mono bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors text-center"
            >
              Narrow Gauge
            </button>
          </div>

          {/* Interactive Canvas Overlay */}
          <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 shadow-inner group">
            {drawing && (
              <div className="absolute top-2 left-2 z-10 bg-blue-600 text-white text-xs font-mono px-2.5 py-1 rounded shadow-sm flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5" />
                <span>Click image to plot polygon nodes</span>
              </div>
            )}

            {!imgError ? (
              <img
                ref={imageRef}
                src={imagePreviewUrl}
                alt="Zone preview"
                className="w-full object-contain max-h-64"
                onLoad={() => { setImgLoaded(true); setImgError(false); drawCanvas() }}
                onError={() => { setImgLoaded(false); setImgError(true) }}
              />
            ) : (
              <div className="p-6 text-center text-xs text-slate-400 font-mono">
                Preview unavailable in browser for this camera format — detection uses standard danger corridor.
              </div>
            )}
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full"
              style={{ cursor: drawing ? 'crosshair' : 'default' }}
              onClick={handleCanvasClick}
            />
          </div>

          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              {!drawing ? (
                <button
                  id="draw-zone-btn"
                  className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                  onClick={() => { setLocalPts([]); setDrawing(true) }}
                  disabled={disabled}
                >
                  <Crosshair className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Define Custom Zone</span>
                </button>
              ) : (
                <button
                  id="confirm-zone-btn"
                  className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
                  onClick={commitZone}
                  disabled={localPts.length < 3}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Lock Zone ({localPts.length} pts)</span>
                </button>
              )}

              <button
                className="btn-secondary text-xs py-1.5 px-3"
                onClick={() => applyPreset(DEFAULT_ZONE)}
                disabled={disabled}
                title="Reset to standard center track"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <button
              className="btn-secondary text-xs py-1.5 px-2.5 text-slate-500 hover:text-red-600 dark:hover:text-red-400"
              onClick={clearZone}
              disabled={disabled}
              title="Disable danger zone filter"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-6 text-center rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <Crosshair className="w-7 h-7 text-slate-400 mb-1.5" />
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Track Clearance Envelope</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs">
            Upload an image to visually plot the ballast bed boundaries and calibrate false-positive exclusion zones.
          </p>
        </div>
      )}
    </div>
  )
}
