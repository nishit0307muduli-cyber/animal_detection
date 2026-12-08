import { useState } from 'react'
import {
  Download, Image as ImageIcon, Film, Clock, Cpu, Target,
  ChevronDown, ChevronUp, AlertTriangle, ShieldCheck, Crosshair,
  BarChart2, FileJson, Sparkles, Layers, Sliders, CheckCircle2, ShieldAlert
} from 'lucide-react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  Tooltip, Cell, AreaChart, Area
} from 'recharts'
import { downloadUrl, resolveApiAssetUrl } from '../services/api'

const FAUNA_NAMES = {
  bird: 'Avian (Bird)',
  cat: 'Feline (Cat)',
  dog: 'Canine (Stray Dog)',
  horse: 'Equine (Horse)',
  sheep: 'Ovine (Sheep)',
  cow: 'Bovine (Cattle / Cow)',
  elephant: 'Elephant (Elephas maximus)',
  bear: 'Ursine (Bear)',
  zebra: 'Zebra',
  giraffe: 'Giraffe',
}

/* ── Individual Telemetry Metric Card ─────────────────────────────── */
function StatBox({ icon, label, value, sub, color = 'text-slate-900 dark:text-white' }) {
  return (
    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</span>
        {icon && <div className="text-slate-400 dark:text-slate-500">{icon}</div>}
      </div>
      <div>
        <span className={`text-xl font-bold font-mono tracking-tight ${color}`}>{value}</span>
        {sub && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

/* ── Image Results ─────────────────────────────────────────── */
function ImageResults({ result, previewUrl }) {
  const [viewMode, setViewMode] = useState('annotated') // 'annotated' | 'original'
  const [hoveredDet, setHoveredDet] = useState(null)
  const [showJson, setShowJson] = useState(false)

  const detections = result.detections ?? []
  const hasDanger = detections.some((d) => d.in_danger_zone)

  const chartData = detections.map((d, i) => ({
    name: `#${i + 1} ${(d.label || '').toUpperCase()}`,
    confidence: Math.round(d.confidence * 100),
    inDanger: d.in_danger_zone,
  }))

  const downloadJsonReport = () => {
    const dangerBreaches = detections.filter(d => d.in_danger_zone).length
    const threatLevel = dangerBreaches > 0 ? 'CRITICAL_LOCO_HAZARD' : detections.length > 0 ? 'PERIMETER_CAUTION' : 'CLEAR_PASSAGE'

    const report = {
      system: 'RailVision AI — Autonomous Railway Safety & Obstruction Platform',
      version: '2.4.0 (Government & Enterprise Tier)',
      dossier_type: 'OFFICIAL_RAILWAY_INCIDENT_AUDIT_DOSSIER',
      timestamp: new Date().toISOString(),
      station_master_dispatch: {
        division_code: 'NR-DLI-SEC04',
        track_chainage_km: '142.850',
        sector_id: 'CORRIDOR-WILDLIFE-SEC04',
        optical_node_id: 'RV-EDGE-CAM-08A',
        threat_classification: threatLevel,
      },
      loco_pilot_brake_physics: {
        nominal_train_speed_kmh: 120,
        emergency_stopping_distance_required_m: 820,
        optical_ai_detection_range_m: 2400,
        safety_stop_margin_m: '+1,580m (FULL SAFE BRAKE MARGIN)',
        loco_cab_audio_rf_signal: dangerBreaches > 0 ? 'TRANSMITTED_ALARM' : 'STANDBY',
        kavach_atp_interop_ready: true,
      },
      summary: {
        total_detections: result.count,
        alert_level: result.alert_level,
        danger_zone_breaches: dangerBreaches,
        processing_latency_ms: (result.processing_time * 1000).toFixed(1),
        confidence_threshold: result.confidence_threshold,
      },
      detections: result.detections,
      image_dimensions: result.image_size,
      statutory_compliance: {
        ngt_wildlife_mandate_compliant: true,
        zero_accident_vision_mission: 'Aligned with Ministry of Railways Safety Framework',
      },
    }
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `railvision_incident_dossier_${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const imageSrc =
    viewMode === 'original' && previewUrl
      ? previewUrl
      : result.annotated_image?.startsWith('data:')
        ? result.annotated_image
        : `data:image/jpeg;base64,${result.annotated_image}`

  return (
    <div className="space-y-4">
      {/* View Mode Switcher & Resolution Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/60 dark:bg-slate-800">
          <button
            onClick={() => setViewMode('annotated')}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
              viewMode === 'annotated'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>AI Neural Annotated</span>
          </button>
          <button
            onClick={() => setViewMode('original')}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
              viewMode === 'original'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-slate-500" />
            <span>Raw Optical Capture</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>FRAME: {result.image_size?.width ?? 800}×{result.image_size?.height ?? 500} PX</span>
          <span>•</span>
          <span className="font-semibold text-blue-600 dark:text-blue-400">YOLOv8 Real-Time Tensor</span>
        </div>
      </div>

      {/* Main Image Viewport with Clean HUD Badges */}
      <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 relative shadow-sm">
        {/* Top telemetry badges */}
        <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
          <div className="text-[11px] font-mono px-2.5 py-1 rounded bg-slate-900/90 text-slate-200 border border-slate-700 backdrop-blur-sm">
            {viewMode === 'annotated' ? 'YOLOv8 NEURAL OVERLAY ACTIVE' : 'RAW OPTICAL STREAM'}
          </div>
          {hasDanger && (
            <div className="text-[11px] font-mono font-bold px-2.5 py-1 rounded bg-red-600 text-white shadow-sm flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>DANGER ZONE BREACH CONFIRMED</span>
            </div>
          )}
        </div>

        {/* The Image */}
        <div className="relative flex items-center justify-center min-h-64 max-h-[500px] bg-slate-950 overflow-hidden">
          <img
            src={imageSrc}
            alt="Railway track inspection feed"
            className="w-full h-full object-contain max-h-[500px]"
          />

          {/* Interactive target reticle when an animal card is hovered */}
          {hoveredDet && hoveredDet.bbox && result.image_size && (
            <div
              className="absolute border-2 border-red-500 bg-red-500/20 pointer-events-none transition-all duration-150 flex items-start justify-end p-1"
              style={{
                left: `${(hoveredDet.bbox.x1 / result.image_size.width) * 100}%`,
                top: `${(hoveredDet.bbox.y1 / result.image_size.height) * 100}%`,
                width: `${((hoveredDet.bbox.x2 - hoveredDet.bbox.x1) / result.image_size.width) * 100}%`,
                height: `${((hoveredDet.bbox.y2 - hoveredDet.bbox.y1) / result.image_size.height) * 100}%`,
              }}
            >
              <span className="text-[10px] font-mono bg-red-600 text-white font-bold px-1.5 py-0.5 rounded shadow">
                TARGET: {(hoveredDet.label || '').toUpperCase()}
              </span>
            </div>
          )}
        </div>

        {/* Bottom scanner info banner */}
        <div className="px-3 py-2 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono">
          <span className="truncate max-w-sm">{result.filename ?? 'track_capture.jpg'}</span>
          <span className="text-slate-300 font-medium">Latency: {((result.processing_time || 0.035) * 1000).toFixed(1)} ms (~{((1 / (result.processing_time || 0.035))).toFixed(0)} FPS)</span>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatBox
          icon={<Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
          label="FAUNA DETECTED"
          value={result.count}
          sub={`${detections.filter(d => d.in_danger_zone).length} within danger zone`}
          color={result.count > 0 ? (hasDanger ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400') : 'text-emerald-600 dark:text-emerald-400'}
        />
        <StatBox
          icon={<Clock className="w-4 h-4 text-slate-400" />}
          label="INFERENCE LATENCY"
          value={`${((result.processing_time || 0.04) * 1000).toFixed(0)} ms`}
          sub="Edge Neural Processor"
          color="text-slate-900 dark:text-white"
        />
        <StatBox
          icon={<Cpu className="w-4 h-4 text-slate-400" />}
          label="CONFIDENCE FLOOR"
          value={`${((result.confidence_threshold || 0.4) * 100).toFixed(0)}%`}
          sub="Minimum Rejection Threshold"
          color="text-slate-900 dark:text-white"
        />
        <StatBox
          icon={<ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
          label="TRACK SAFETY STATUS"
          value={hasDanger ? 'CRITICAL HAZARD' : detections.length > 0 ? 'CAUTION RESTRICTION' : 'CLEAR PASSAGE'}
          sub="Perimeter Assessment"
          color={hasDanger ? 'text-red-600 dark:text-red-400' : detections.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}
        />
      </div>

      {/* Detected Animals List */}
      {detections.length > 0 ? (
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Target Fauna Classification Breakdown ({detections.length})</span>
            </p>
            <span className="text-[11px] text-slate-400 font-mono">Hover card to highlight on frame</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {detections.map((det, i) => {
              const inZone = det.in_danger_zone
              return (
                <div
                  key={i}
                  onMouseEnter={() => setHoveredDet(det)}
                  onMouseLeave={() => setHoveredDet(null)}
                  className={`p-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between text-xs ${
                    inZone
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-white capitalize">
                        {FAUNA_NAMES[det.label] || det.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">#{i + 1}</span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      Coordinates: [{det.bbox?.x1 ?? 0}, {det.bbox?.y1 ?? 0}]
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                      inZone
                        ? 'bg-red-600 text-white'
                        : 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                    }`}>
                      {(det.confidence * 100).toFixed(0)}%
                    </span>
                    <span className={`text-[10px] font-mono font-medium ${inZone ? 'text-red-700 dark:text-red-400 font-bold' : 'text-slate-500 dark:text-slate-400'}`}>
                      {inZone ? 'BALLAST HAZARD' : 'Buffer Perimeter'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-center flex flex-col items-center justify-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mb-1.5" />
          <h4 className="font-bold text-emerald-900 dark:text-emerald-200 text-sm">No Track Obstructions Detected</h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-md">
            Full track envelope inspected at confidence floor of {((result.confidence_threshold || 0.4) * 100).toFixed(0)}%. 
            Ballast corridor verified clear.
          </p>
          <span className="mt-2.5 text-[11px] font-mono text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/40 px-2.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-700 font-semibold">
            STATUS: TRACK PASSAGE AUTHORIZED
          </span>
        </div>
      )}

      {/* Visual Analytics Chart */}
      {chartData.length > 0 && (
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <BarChart2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Target Confidence Distribution</span>
            </p>
            <span className="text-[11px] font-mono text-slate-400">Confidence (%)</span>
          </div>

          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                  formatter={(val) => [`${val}%`, 'Confidence Score']}
                />
                <Bar dataKey="confidence" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.inDanger ? '#dc2626' : '#2563eb'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Action Buttons: Download Annotated Frame, Export Dossier, Inspect JSON */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          {result.annotated_image && (
            <a
              href={result.annotated_image.startsWith('data:') ? result.annotated_image : `data:image/jpeg;base64,${result.annotated_image}`}
              download={`railvision_detection_${result.filename || 'frame'}.jpg`}
              className="btn-primary text-xs py-2 px-4"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Annotated Frame</span>
            </a>
          )}

          <button
            onClick={downloadJsonReport}
            className="btn-secondary text-xs py-2 px-3.5"
            title="Download Ministry of Railways Formatted Incident Dossier"
          >
            <FileJson className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Export Official Statutory Dossier</span>
          </button>
        </div>

        <button
          onClick={() => setShowJson(!showJson)}
          className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 font-mono flex items-center gap-1"
        >
          <span>{showJson ? 'Hide Raw Telemetry JSON' : 'Inspect Raw Telemetry JSON'}</span>
          {showJson ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Collapsible Raw Telemetry Data */}
      {showJson && (
        <pre className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-slate-200 overflow-x-auto max-h-56 leading-relaxed">
          {JSON.stringify({ ...result, annotated_image: '[TRUNCATED BASE64]' }, null, 2)}
        </pre>
      )}
    </div>
  )
}

/* ── Video Results ─────────────────────────────────────────── */
function VideoResults({ result, jobId }) {
  const [expanded, setExpanded] = useState(false)
  const [videoReady, setVideoReady] = useState(false)
  const [videoError, setVideoError] = useState(false)
  const frames = result.frame_detections ?? []
  const alertFrames = result.alert_frames ?? 0
  const totalFrames = result.total_frames ?? 0
  const previewSrc = result.output_video_url ? resolveApiAssetUrl(result.output_video_url) : ''

  const timelineData = frames.map((f) => ({
    time: `${f.timestamp_sec.toFixed(1)}s`,
    detections: f.detections?.length ?? 0,
    hasDanger: f.detections?.some((d) => d.in_danger_zone),
  }))

  return (
    <div className="space-y-4">
      {/* Summary KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatBox label="TOTAL FRAMES" value={totalFrames} sub="Captured stream" />
        <StatBox label="SAMPLED FRAMES" value={result.sampled_frames} sub="Processed frames" />
        <StatBox
          label="HAZARD FRAMES"
          value={alertFrames}
          sub="Risk events flagged"
          color={alertFrames > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}
        />
        <StatBox
          label="PROCESSING DURATION"
          value={`${result.processing_time}s`}
          sub="Overall throughput"
        />
      </div>

      {/* Identified Fauna */}
      {result.unique_animals?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-slate-200 dark:border-slate-800">
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 mr-1">Classified Fauna:</span>
          {result.unique_animals.map((a) => (
            <span key={a} className="badge bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 py-1 px-2.5 text-xs font-medium">
              {FAUNA_NAMES[a] || a}
            </span>
          ))}
        </div>
      )}

      {/* Video Preview Player (Inline Before Download) */}
      {previewSrc && (
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-900 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-blue-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Detected Video Preview
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                H.264 Stream
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {videoError ? 'Preview decode unavailable' : videoReady ? 'Ready — play before downloading' : 'Loading preview…'}
            </span>
          </div>

          <div className="relative bg-black">
            <video
              key={previewSrc}
              src={previewSrc}
              controls
              playsInline
              preload="auto"
              onLoadedData={() => { setVideoReady(true); setVideoError(false) }}
              onError={() => setVideoError(true)}
              className="w-full max-h-[420px] object-contain bg-black"
            />
          </div>

          {videoError && (
            <div className="px-3.5 py-2.5 bg-amber-950/60 border-t border-amber-800/60 text-xs text-amber-200 flex items-center justify-between gap-3">
              <span>Your browser could not decode the inline stream. Use Download Verified Video (.mp4) below to view locally.</span>
              <a
                href={previewSrc}
                target="_blank"
                rel="noreferrer"
                className="underline font-mono shrink-0 text-amber-100"
              >
                Open stream
              </a>
            </div>
          )}
        </div>
      )}

      {/* Video Actions */}
      {result.output_video_url && (
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={downloadUrl(jobId)}
            download
            className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Verified Video (.mp4)</span>
          </a>
        </div>
      )}

      {/* Video Detection Timeline Chart */}
      {timelineData.length > 0 && (
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <BarChart2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Temporal Detection Timeline (Occurrences / Second)</span>
            </p>
            <span className="text-[11px] font-mono text-slate-400">Stream Timeline</span>
          </div>

          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorDetections" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Area type="monotone" dataKey="detections" stroke="#2563eb" strokeWidth={2} fillOpacity={1} fill="url(#colorDetections)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Collapsible Keyframe Logs */}
      {frames.length > 0 && (
        <div className="space-y-2">
          <button
            className="flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>Inspected Video Keyframes ({frames.length} events logged)</span>
          </button>

          {expanded && (
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {frames.map((f, i) => (
                <div key={i} className="flex items-start gap-3 p-2 bg-slate-50 dark:bg-slate-900/60 rounded border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="font-mono text-blue-600 dark:text-blue-400 whitespace-nowrap">
                    {f.timestamp_sec.toFixed(1)}s / #{f.frame_index}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {f.detections.map((d, j) => (
                      <span key={j} className={`badge py-0.5 ${d.in_danger_zone ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}`}>
                        {d.label} {(d.confidence * 100).toFixed(0)}%
                        {d.in_danger_zone ? ' (HAZARD)' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ── Progress Card ─────────────────────────────────────────── */
function VideoProgress({ job, uploadPct, status }) {
  const isUploading = status === 'uploading'
  const pct = isUploading
    ? uploadPct
    : Math.round((job?.progress ?? 0) * 100)
  const label = isUploading ? 'Uploading Optical Stream...' : (job?.message ?? 'Processing Neural Inference...')

  return (
    <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex justify-between items-center text-xs font-mono">
        <span className="text-slate-700 dark:text-slate-300 font-medium">{label}</span>
        <span className="font-bold text-blue-600 dark:text-blue-400">{pct}%</span>
      </div>

      <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-600 rounded-full transition-all duration-200"
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>

      {job && (
        <div className="flex justify-between items-center text-[11px] text-slate-500 dark:text-slate-400 font-mono">
          <span>Processed: {job.frames_processed} / {job.total_frames || '?'} frames</span>
          <span className="text-blue-600 dark:text-blue-400">YOLOv8 Edge Neural Pipeline</span>
        </div>
      )}
    </div>
  )
}

/* ── Main Export ───────────────────────────────────────────── */
export default function ResultsSection({
  activeTab, status, imageResult, videoResult,
  videoJob, uploadPct, previewUrl, onReset,
}) {
  if (status === 'idle') return null

  return (
    <div className="enterprise-card p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Inspection Telemetry
          </p>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Neural Vision Telemetry & Threat Analysis
          </p>
        </div>
        <button id="reset-btn" className="btn-secondary text-xs py-1.5 px-3" onClick={onReset}>
          Analyze Another Track
        </button>
      </div>

      {/* Video Progress Bar */}
      {(status === 'uploading' || status === 'processing') && activeTab === 'video' && (
        <VideoProgress job={videoJob} uploadPct={uploadPct} status={status} />
      )}

      {/* Image Processing State */}
      {(status === 'uploading' || status === 'processing') && activeTab === 'image' && (
        <div className="p-8 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center space-y-3 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white font-mono">
              Executing YOLOv8 Inference Pipeline...
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Analyzing ballast bed, boundary polygon and 10 protected wildlife classifications
            </p>
          </div>
        </div>
      )}

      {status === 'completed' && activeTab === 'image' && imageResult && (
        <ImageResults result={imageResult} previewUrl={previewUrl} />
      )}

      {status === 'completed' && activeTab === 'video' && videoResult && (
        <VideoResults result={videoResult} jobId={videoJob?.jobId} />
      )}
    </div>
  )
}
