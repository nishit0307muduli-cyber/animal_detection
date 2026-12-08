import { useRef, useState } from 'react'
import { Upload, Image as ImageIcon, Film, Camera, History, FolderOpen, Train, ShieldAlert, CheckCircle2, AlertTriangle } from 'lucide-react'
import { DEMO_SCENARIOS } from '../utils/demoScenarios'

const IMAGE_ACCEPT = 'image/*'
const VIDEO_ACCEPT = 'video/*,.mp4,.avi,.mov,.mkv,.webm,.m4v,.3gp'

export default function UploadSection({
  activeTab,
  onTabChange,
  onFileSelect,
  onSelectDemo,
  disabled
}) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)

  const accept = activeTab === 'image' ? IMAGE_ACCEPT : VIDEO_ACCEPT

  const handleFile = (file) => {
    if (!file) return
    onFileSelect(file)
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    handleFile(file)
  }

  return (
    <div className="enterprise-card p-5 space-y-4">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Surveillance Input
          </p>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Optical Sensor & Feed Channel
          </p>
        </div>

        {/* Media Type Tabs: Image, Video, Live Cam, History */}
        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
          <button
            id="tab-image"
            className={`tab-btn ${activeTab === 'image' ? 'active' : ''}`}
            onClick={() => onTabChange('image')}
            disabled={disabled}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Image</span>
          </button>
          <button
            id="tab-video"
            className={`tab-btn ${activeTab === 'video' ? 'active' : ''}`}
            onClick={() => onTabChange('video')}
            disabled={disabled}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video</span>
          </button>
          <button
            id="tab-live"
            className={`tab-btn ${activeTab === 'live' ? 'active' : ''}`}
            onClick={() => onTabChange('live')}
            disabled={disabled}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Live Camera</span>
          </button>
          <button
            id="tab-history"
            className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => onTabChange('history')}
            disabled={disabled}
          >
            <History className="w-3.5 h-3.5" />
            <span>Audit Log</span>
          </button>
        </div>
      </div>

      {/* Live Cam Notice */}
      {activeTab === 'live' && (
        <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 text-xs text-blue-900 dark:text-blue-200 space-y-1">
          <p className="font-semibold flex items-center gap-1.5 font-sans">
            <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Real-Time Optical Sensor Active</span>
          </p>
          <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
            Streaming active optical frames through edge inference. Supported inputs include mobile device rear cameras, USB industrial webcams, and RTSP CCTV endpoints.
          </p>
        </div>
      )}

      {/* History Notice */}
      {activeTab === 'history' && (
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1">
          <p className="font-semibold flex items-center gap-1.5 font-sans">
            <History className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            <span>Statutory Incident Register Active</span>
          </p>
          <p className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed">
            Access past inspection timestamps, target coordinates, danger breach classifications, and export statutory audit reports in CSV and JSON formats.
          </p>
        </div>
      )}

      {/* Official Benchmark Corridors (Image mode) */}
      {activeTab === 'image' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              Standard Railway Benchmark Scenarios
            </span>
            <span className="text-[11px] font-mono text-slate-400">Validated Test Slices</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DEMO_SCENARIOS.map((demo) => {
              const isDanger = demo.riskLevel === 'danger'
              const isWarning = demo.riskLevel === 'warning'
              const badgeCls = isDanger
                ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800'
                : isWarning
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'

              return (
                <button
                  key={demo.id}
                  onClick={() => onSelectDemo(demo)}
                  disabled={disabled}
                  className="flex flex-col text-left p-3 rounded-lg bg-slate-50 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-colors text-xs group cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {demo.title}
                    </span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border uppercase font-semibold ${badgeCls}`}>
                      {demo.riskLevel === 'danger' ? 'Hazard' : demo.riskLevel === 'warning' ? 'Caution' : 'Clear'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {demo.subtitle}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Clean Drag & Drop File Zone (Image & Video modes) */}
      {(activeTab === 'image' || activeTab === 'video') && (
        <div className="space-y-2 pt-1">
          <div
            id="drop-zone"
            className={`drop-zone p-6 text-center ${
              dragging ? 'active' : ''
            } ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
          >
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-2">
              <Upload className="w-5 h-5" />
            </div>

            <div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                {dragging ? 'Release file to analyze' : 'Click to select or drag and drop track feed'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                {activeTab === 'image'
                  ? 'JPEG, PNG, WebP (Standard Resolution • Up to 25MB)'
                  : 'MP4, AVI, MOV (Video Keyframe Sampling • Up to 500MB)'}
              </p>
            </div>

            <button
              id="browse-btn"
              type="button"
              className="btn-secondary text-xs py-1.5 px-3 mt-1 inline-flex items-center gap-1.5"
              onClick={(e) => { e.stopPropagation(); inputRef.current?.click() }}
              disabled={disabled}
            >
              <FolderOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Browse Local Drive</span>
            </button>

            <input
              ref={inputRef}
              type="file"
              accept={accept}
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0])
                e.target.value = ''
              }}
              disabled={disabled}
            />
          </div>
        </div>
      )}
    </div>
  )
}
