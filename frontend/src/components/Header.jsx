import { useState, useEffect } from 'react'
import {
  Train, Activity, AlertTriangle, CheckCircle2, Loader2, Wifi, WifiOff,
  Volume2, VolumeX, Shield, Info, Server, Settings, ExternalLink, RefreshCw,
  Building2, FileText, Sun, Moon, Monitor, Clock, Signpost, CircleDot
} from 'lucide-react'
import { getApiBaseUrl, setApiBaseUrl } from '../services/api'
import GovtPitchModal from './GovtPitchModal'

const STATUS_CONFIG = {
  idle:       { label: 'System Normal',       color: 'text-emerald-700 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40', border: 'border-emerald-200 dark:border-emerald-800/60', dot: 'bg-emerald-600 dark:bg-emerald-400', Icon: CheckCircle2 },
  uploading:  { label: 'Acquiring Optical Feed', color: 'text-blue-700 dark:text-blue-400',    bg: 'bg-blue-50 dark:bg-blue-950/40',    border: 'border-blue-200 dark:border-blue-800/60',    dot: 'bg-blue-600 dark:bg-blue-400',    Icon: Loader2, spin: true },
  processing: { label: 'Inference Active',    color: 'text-amber-700 dark:text-amber-400',   bg: 'bg-amber-50 dark:bg-amber-950/40',  border: 'border-amber-200 dark:border-amber-800/60',  dot: 'bg-amber-600 dark:bg-amber-400',  Icon: Activity },
  completed:  { label: 'Audit Logged',        color: 'text-emerald-700 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40', border: 'border-emerald-200 dark:border-emerald-800/60', dot: 'bg-emerald-600 dark:bg-emerald-400', Icon: CheckCircle2 },
  error:      { label: 'Telemetry Fault',     color: 'text-red-700 dark:text-red-400',       bg: 'bg-red-50 dark:bg-red-950/40',      border: 'border-red-200 dark:border-red-800/60',      dot: 'bg-red-600 dark:bg-red-400',      Icon: AlertTriangle },
}

export default function Header({
  status,
  backendStatus = 'online', // 'online' | 'waking_up' | 'offline'
  onRefreshBackend,
  soundEnabled,
  onToggleSound,
  activeTab,
  onTabChange,
  theme = 'system',
  resolvedTheme = 'dark',
  onChangeTheme,
}) {
  const [time, setTime] = useState('')
  const [showInfo, setShowInfo] = useState(false)
  const [showPitchModal, setShowPitchModal] = useState(false)
  const [showServerModal, setShowServerModal] = useState(false)
  const [serverUrlInput, setServerUrlInput] = useState('')
  const [isPinging, setIsPinging] = useState(false)

  useEffect(() => {
    setServerUrlInput(getApiBaseUrl())
  }, [showServerModal])

  useEffect(() => {
    const update = () => {
      const now = new Date()
      setTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }))
    }
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [])

  const handleSaveServerUrl = async (e) => {
    e.preventDefault()
    setApiBaseUrl(serverUrlInput)
    setIsPinging(true)
    if (onRefreshBackend) {
      await onRefreshBackend(true)
    }
    setIsPinging(false)
    setShowServerModal(false)
  }

  const handlePingServer = async () => {
    setIsPinging(true)
    if (onRefreshBackend) {
      await onRefreshBackend(true)
    }
    setIsPinging(false)
  }

  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.idle
  const { label, color, bg, border, dot, Icon, spin } = cfg

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-navy-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-3 transition-colors duration-200">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">

          {/* Brand & Institutional Identity */}
          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
            <div className="flex items-center gap-3 group cursor-pointer" onClick={() => onTabChange && onTabChange('image')}>
              <div className="w-10 h-10 rounded-lg bg-blue-600 dark:bg-blue-600 flex items-center justify-center text-white shadow-sm flex-shrink-0">
                <Train className="w-5 h-5 text-white" />
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5 font-sans">
                    <span>RAIL VISION AI</span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      v2.4
                    </span>
                  </h1>
                  <span className="hidden sm:inline text-xs font-mono text-slate-400">|</span>
                  <span className="hidden sm:inline text-[11px] font-mono text-blue-700 dark:text-blue-400 font-medium">
                    Railway Safety & Wildlife Protection
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <span>Ministry of Railways / RDSO Framework Aligned</span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span>Kavach Interop Ready</span>
                </p>
              </div>
            </div>

            {/* Mobile Header Quick Actions */}
            <div className="flex items-center gap-1.5 md:hidden">
              <button
                onClick={() => setShowPitchModal(true)}
                className="px-2 py-1 text-[11px] font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
              >
                Dossier
              </button>
            </div>
          </div>

          {/* Telemetry, Controls & Operational Status */}
          <div className="flex items-center flex-wrap justify-end gap-2 sm:gap-2.5 w-full md:w-auto">
            {/* Segmented Light / System / Dark Theme Switcher */}
            {onChangeTheme && (
              <div
                role="radiogroup"
                aria-label="Theme preference"
                className="relative inline-grid grid-cols-3 items-center p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-900/90 shadow-subtle"
              >
                {/* Smooth Sliding Pill Indicator */}
                <span
                  aria-hidden="true"
                  className={`theme-pill-slider pointer-events-none absolute top-0.5 left-0.5 h-7 w-8 rounded-md bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-sm ${
                    theme === 'light'
                      ? 'translate-x-0'
                      : theme === 'system'
                      ? 'translate-x-8'
                      : 'translate-x-[64px]'
                  }`}
                />
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'light'}
                  onClick={() => onChangeTheme('light')}
                  title="Light Mode"
                  aria-label="Light Mode"
                  className={`relative z-10 w-8 h-7 flex items-center justify-center rounded-md transition-colors duration-200 cursor-pointer ${
                    theme === 'light'
                      ? 'text-amber-600'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Sun className={`w-3.5 h-3.5 transition-transform duration-300 ${theme === 'light' ? 'scale-110 rotate-0' : 'scale-95 -rotate-12'}`} />
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'system'}
                  onClick={() => onChangeTheme('system')}
                  title={`System Default (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})`}
                  aria-label={`System Default (currently ${resolvedTheme})`}
                  className={`relative z-10 w-8 h-7 flex items-center justify-center rounded-md transition-colors duration-200 cursor-pointer ${
                    theme === 'system'
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Monitor className={`w-3.5 h-3.5 transition-transform duration-300 ${theme === 'system' ? 'scale-110' : 'scale-95'}`} />
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'dark'}
                  onClick={() => onChangeTheme('dark')}
                  title="Dark Mode"
                  aria-label="Dark Mode"
                  className={`relative z-10 w-8 h-7 flex items-center justify-center rounded-md transition-colors duration-200 cursor-pointer ${
                    theme === 'dark'
                      ? 'text-blue-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Moon className={`w-3.5 h-3.5 transition-transform duration-300 ${theme === 'dark' ? 'scale-110 rotate-0' : 'scale-95 rotate-12'}`} />
                </button>
              </div>
            )}

            {/* Loco-Pilot Driver Cab & Independent Traffic AI Module Switchers */}
            {onTabChange && (
              <>
                <button
                  onClick={() => onTabChange(activeTab === 'traffic_sign' ? 'image' : 'traffic_sign')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors shadow-sm cursor-pointer ${
                    activeTab === 'traffic_sign'
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  title="AI Traffic Sign Detection & Recognition"
                >
                  <Signpost className={`w-3.5 h-3.5 ${activeTab === 'traffic_sign' ? 'text-white' : 'text-blue-500 dark:text-blue-400'}`} />
                  <span>Traffic Signs</span>
                </button>

                <button
                  onClick={() => onTabChange(activeTab === 'traffic_signal' ? 'image' : 'traffic_signal')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors shadow-sm cursor-pointer ${
                    activeTab === 'traffic_signal'
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  title="AI Traffic Signal Detection & Aspect Recognition"
                >
                  <CircleDot className={`w-3.5 h-3.5 ${activeTab === 'traffic_signal' ? 'text-white' : 'text-emerald-500 dark:text-emerald-400'}`} />
                  <span>Traffic Signals</span>
                </button>

                <button
                  onClick={() => onTabChange(activeTab === 'loco' ? 'image' : 'loco')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors shadow-sm cursor-pointer ${
                    activeTab === 'loco'
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  title="Switch to Locomotive Driver In-Cab Advisory Console"
                >
                  <Train className={`w-3.5 h-3.5 ${activeTab === 'loco' ? 'text-white' : 'text-blue-500 dark:text-blue-400'}`} />
                  <span>{activeTab === 'loco' ? 'Station Console' : 'Loco-Pilot Cab'}</span>
                </button>
              </>
            )}

            {/* Official Institutional Dossier Modal Trigger */}
            <button
              onClick={() => setShowPitchModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-sm cursor-pointer"
              title="Open Official Government Safety Briefing"
            >
              <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Ministry Briefing</span>
            </button>

            {/* Indian Standard Time (IST) Clock */}
            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>IST:</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{time || '00:00:00'}</span>
            </div>

            {/* Audio Alert Toggle */}
            <button
              onClick={onToggleSound}
              title={soundEnabled ? 'Audio Alerts: Enabled (Click to mute)' : 'Audio Alerts: Muted (Click to enable)'}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-600'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="text-[11px]">AUDIO ON</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span className="text-[11px]">MUTED</span>
                </>
              )}
            </button>

            {/* Backend Connectivity Status Pill */}
            <button
              onClick={() => setShowServerModal(true)}
              title="Click to configure cloud backend server or check connection"
              className={`flex items-center gap-1.5 text-xs font-mono px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                backendStatus === 'online'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : backendStatus === 'waking_up'
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${backendStatus === 'online' ? 'bg-emerald-500' : backendStatus === 'waking_up' ? 'bg-amber-500' : 'bg-red-500'}`} />
              <Wifi className="w-3.5 h-3.5" />
              <span className="hidden sm:inline font-medium">
                {backendStatus === 'online' ? 'SERVER ONLINE' : backendStatus === 'waking_up' ? 'CONNECTING...' : 'OFFLINE (DEMO)'}
              </span>
              <Settings className="w-3 h-3 opacity-60 ml-0.5" />
            </button>

            {/* Current Processing Status */}
            <div className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border ${bg} ${border} ${color}`}>
              <span className={`w-2 h-2 rounded-full ${dot}`} />
              <Icon className={`w-3.5 h-3.5 ${spin ? 'animate-spin' : ''}`} />
              <span className="font-mono text-[11px]">{label.toUpperCase()}</span>
            </div>

            {/* System Info Button */}
            <button
              onClick={() => setShowInfo(!showInfo)}
              className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 transition-colors shadow-sm cursor-pointer"
              title="System Specification & Architecture"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Backend Server Configuration Modal */}
        {showServerModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm animate-fade-in">
            <div className="bg-white dark:bg-navy-950 max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 rounded-xl shadow-enterprise-lg relative">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-sm">
                  <Server className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Optical Sensor & Server Endpoint</span>
                </div>
                <button
                  onClick={() => setShowServerModal(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 text-xs"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Connection Status:</span>
                  <span className={`font-mono font-medium px-2 py-0.5 rounded border text-[11px] ${
                    backendStatus === 'online'
                      ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : backendStatus === 'waking_up'
                      ? 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                  }`}>
                    {backendStatus === 'online' ? 'CONNECTED • 200 OK' : backendStatus === 'waking_up' ? 'INITIALIZING (~30s)' : 'UNREACHABLE'}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p className="font-medium text-slate-900 dark:text-slate-100 mb-1">Architecture Endpoint:</p>
                  <p>
                    Point the frontend dashboard to your active FastAPI inference instance (local workstation or cloud edge cluster).
                  </p>
                </div>

                <form onSubmit={handleSaveServerUrl} className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                      API Server Host URL:
                    </label>
                    <input
                      type="text"
                      value={serverUrlInput}
                      onChange={(e) => setServerUrlInput(e.target.value)}
                      placeholder="http://localhost:8000 or https://your-server.onrender.com"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={isPinging}
                      className="btn-primary text-xs py-2 px-4 flex-1"
                    >
                      {isPinging ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>Save & Verify Connection</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePingServer}
                      disabled={isPinging}
                      className="btn-secondary text-xs py-2 px-3"
                      title="Test Health Check Endpoint"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* System Architecture Information Card */}
        {showInfo && (
          <div className="mt-3 p-4 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-3 animate-fade-in shadow-sm">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Technical Specifications & Standards Alignment</span>
              </span>
              <button onClick={() => setShowInfo(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs">
                ✕ Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] font-mono">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-blue-600 dark:text-blue-400 mb-0.5">Neural Detection Model</p>
                <p className="text-slate-600 dark:text-slate-400">YOLOv8 Edge Real-Time Model (384×640 px)</p>
                <p className="text-slate-500 mt-1">10 Protected Wildlife & Livestock Classes</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-blue-600 dark:text-blue-400 mb-0.5">Statutory & Operational Mandate</p>
                <p className="text-slate-600 dark:text-slate-400">National Green Tribunal (NGT) Wildlife Corridor Order</p>
                <p className="text-slate-500 mt-1">Indian Railways Zero-Accident Mission</p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-blue-600 dark:text-blue-400 mb-0.5">Locomotive Driver Advisory</p>
                <p className="text-slate-600 dark:text-slate-400">Dynamic Stopping Distance: v²/(2a) + v·t</p>
                <p className="text-slate-500 mt-1">Acoustic Deterrents: Plan Bee, Ultrasonic, Horn</p>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Official Government Briefing Modal */}
      <GovtPitchModal isOpen={showPitchModal} onClose={() => setShowPitchModal(false)} />
    </>
  )
}
