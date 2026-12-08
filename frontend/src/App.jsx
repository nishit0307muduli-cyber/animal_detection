import { useState, useEffect, useCallback, useRef } from 'react'
import { getHealth, getApiBaseUrl } from './services/api'
import { prepareCameraImageForUpload } from './utils/imagePrep'
import { useDetection } from './hooks/useDetection'
import { useAnimatedCounter } from './hooks/useAnimatedCounter'
import { playSound } from './utils/audioAlert'
import Header from './components/Header'
import UploadSection from './components/UploadSection'
import DetectionSettings from './components/DetectionSettings'
import DangerZoneConfig from './components/DangerZoneConfig'
import ResultsSection from './components/ResultsSection'
import AlertSection from './components/AlertSection'
import HistorySection from './components/HistorySection'
import LiveCameraSection from './components/LiveCameraSection'
import LocoPilotSection from './components/LocoPilotSection'
import TrafficSignSection from './components/TrafficSignSection'
import TrafficSignalSection from './components/TrafficSignalSection'
import { ShieldAlert, Zap, Radio, Train, Camera, History, CheckCircle2 } from 'lucide-react'

// Default danger zone — horizontal strip 35–65% of image height
const DEFAULT_ZONE = [
  { x: 0, y: 35 }, { x: 100, y: 35 },
  { x: 100, y: 65 }, { x: 0, y: 65 },
]

export default function App() {
  // ── Dynamic Theme Management (Light / System / Dark) ───────
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('railvision_theme')
      return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
    } catch {
      return 'system'
    }
  })

  const [systemTheme, setSystemTheme] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return 'dark'
  })

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (e) => {
      setSystemTheme(e.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])

  const resolvedTheme = theme === 'system' ? systemTheme : theme
  const isFirstThemeRender = useRef(true)
  const themeTimerRef = useRef(null)

  useEffect(() => {
    try {
      localStorage.setItem('railvision_theme', theme)
    } catch (e) {
      console.warn('Could not save theme preference', e)
    }
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    if (isFirstThemeRender.current) {
      isFirstThemeRender.current = false
      root.classList.toggle('light', resolvedTheme === 'light')
      root.classList.toggle('dark', resolvedTheme === 'dark')
      return
    }

    root.classList.add('theme-transitioning')
    // Force style flush so synchronized transition rules apply before class toggle
    void root.offsetHeight
    root.classList.toggle('light', resolvedTheme === 'light')
    root.classList.toggle('dark', resolvedTheme === 'dark')

    if (themeTimerRef.current) clearTimeout(themeTimerRef.current)
    themeTimerRef.current = setTimeout(() => {
      root.classList.remove('theme-transitioning')
    }, 520)
  }, [resolvedTheme])

  useEffect(() => {
    return () => {
      if (themeTimerRef.current) clearTimeout(themeTimerRef.current)
      document.documentElement.classList.remove('theme-transitioning')
    }
  }, [])

  // ── Backend health & cold-start wake-up manager ─────────────
  // 'online' | 'waking_up' | 'offline'
  const [backendStatus, setBackendStatus] = useState('waking_up')
  const failCountRef = useRef(0)

  const checkBackend = useCallback(async (isManual = false) => {
    try {
      // 30s timeout on manual or waking check to allow Render free tier container spin-up
      const timeout = isManual || backendStatus === 'waking_up' ? 30000 : 15000
      const res = await getHealth(timeout)
      if (res?.data?.status !== 'ok') {
        throw new Error('Unexpected health response from server')
      }
      setBackendStatus('online')
      failCountRef.current = 0
    } catch (err) {
      if (err.isHtmlFallback || err.response?.status === 404 || err.response?.status === 405) {
        setBackendStatus('offline')
        return
      }
      // If error is timeout or 502/503 (Render waking up from sleep)
      const isRenderSpinup =
        err.code === 'ECONNABORTED' ||
        err.response?.status === 502 ||
        err.response?.status === 503 ||
        err.message?.includes('Network Error')

      if (isRenderSpinup && failCountRef.current < 5) {
        failCountRef.current += 1
        setBackendStatus('waking_up')
      } else if (failCountRef.current < 2) {
        failCountRef.current += 1
        setBackendStatus('waking_up')
      } else {
        setBackendStatus('offline')
      }
    }
  }, [backendStatus])

  // Initial check & interval polling
  useEffect(() => {
    checkBackend(true)
    // If waking up, poll every 6s; otherwise poll every 20s (also keeps Render alive!)
    const intervalTime = backendStatus === 'waking_up' ? 6000 : 20000
    const id = setInterval(() => checkBackend(false), intervalTime)
    return () => clearInterval(id)
  }, [checkBackend, backendStatus])

  // Boolean helper for child components
  const backendOnline = backendStatus === 'online'

  // ── Sound alert setting ───────────────────────────────────
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem('railvision_sound') ?? localStorage.getItem('railguard_sound')
    return saved !== null ? saved === 'true' : true
  })

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev
      localStorage.setItem('railvision_sound', String(next))
      if (next) playSound('ping', true)
      return next
    })
  }, [])

  const setThemePreference = useCallback((nextTheme) => {
    setTheme((prev) => {
      if (prev === nextTheme) return prev
      if (soundEnabled) playSound('ping', true)
      return nextTheme
    })
  }, [soundEnabled])

  // ── Detection state ────────────────────────────────────────
  const {
    status: hookStatus, error: hookError, uploadPct,
    imageResult: hookImageResult, videoJob, videoResult,
    runImageDetection, runVideoDetection, reset: hookReset,
  } = useDetection()

  // Custom demo override state (for instantaneous testing)
  const [demoState, setDemoState] = useState(null)

  // Combined status & result
  const status = demoState ? demoState.status : hookStatus
  const error = demoState ? null : hookError
  const imageResult = demoState ? demoState.result : hookImageResult

  // ── UI state ───────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('image') // 'image' | 'video' | 'live' | 'history'
  const [uploadedFile, setUploadedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [settings, setSettings] = useState({
    confidence: 0.40,
    showLabels: true,
    showConf: true,
    sampleRate: 1,
    dangerZone: DEFAULT_ZONE,
  })

  // ── Persistent History (localStorage) ─────────────────────
  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('railvision_history') || localStorage.getItem('railguard_history')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('railvision_history', JSON.stringify(history.slice(0, 100)))
    } catch (e) {
      console.warn('Could not save history to localStorage', e)
    }
  }, [history])

  const [dismissAlert, setDismissAlert] = useState(false)
  const [liveAlert, setLiveAlert] = useState({ level: 'none', message: '' })
  const lastLiveAlertRef = useRef('none')

  // ── Handle Demo Scenario Selection ────────────────────────
  const handleSelectDemo = useCallback((demo) => {
    hookReset()
    setDismissAlert(false)
    setUploadedFile({ name: demo.result.filename })
    setPreviewUrl(demo.imageUrl)
    setDemoState({
      status: 'completed',
      result: {
        ...demo.result,
        confidence_threshold: settings.confidence,
      }
    })

    // Play tactile sound
    if (demo.riskLevel === 'danger') {
      playSound('danger', soundEnabled)
    } else if (demo.riskLevel === 'warning') {
      playSound('warning', soundEnabled)
    } else {
      playSound('clear', soundEnabled)
    }

    // Add to history
    setHistory((prev) => [
      {
        id: Date.now(),
        filename: demo.result.filename,
        type: 'image',
        timestamp: new Date().toISOString(),
        alertLevel: demo.result.alert_level,
        count: demo.result.count,
      },
      ...prev.slice(0, 99),
    ])
  }, [hookReset, settings.confidence, soundEnabled])

  // ── When a real file is selected → preview + run ───────────
  const handleFileSelect = useCallback(async (file) => {
    if (!file) return
    hookReset()
    setDemoState(null)
    setDismissAlert(false)
    setUploadedFile(file)

    const url = URL.createObjectURL(file)
    setPreviewUrl(url)

    if (activeTab === 'image') {
      const prepared = await prepareCameraImageForUpload(file)
      if (prepared !== file) {
        URL.revokeObjectURL(url)
        setPreviewUrl(URL.createObjectURL(prepared))
      }
      await runImageDetection(prepared, settings)
    } else {
      await runVideoDetection(file, settings)
    }
  }, [activeTab, settings, hookReset, runImageDetection, runVideoDetection])

  // ── Add completed real result to history & trigger sound ────
  useEffect(() => {
    if (demoState) return
    if (hookStatus !== 'completed' || !uploadedFile) return

    const alertLevel =
      (activeTab === 'image' ? hookImageResult?.alert_level : videoResult?.alert_level) ?? 'none'
    const count =
      (activeTab === 'image' ? hookImageResult?.count : videoResult?.alert_frames) ?? 0

    // Play sound notification
    if (alertLevel === 'danger') {
      playSound('danger', soundEnabled)
    } else if (alertLevel === 'warning') {
      playSound('warning', soundEnabled)
    } else {
      playSound('clear', soundEnabled)
    }

    setHistory((prev) => [
      {
        id: Date.now(),
        filename: uploadedFile.name,
        type: activeTab,
        timestamp: new Date().toISOString(),
        alertLevel,
        count,
      },
      ...prev.slice(0, 99),
    ])
  }, [hookStatus, hookImageResult, videoResult, uploadedFile, activeTab, demoState, soundEnabled])

  // ── Settings update ────────────────────────────────────────
  const updateSettings = useCallback((patch) => {
    setSettings((prev) => ({ ...prev, ...patch }))
  }, [])

  // ── Tab change ─────────────────────────────────────────────
  const handleTabChange = useCallback((tab) => {
    setActiveTab(tab)
    if (tab !== 'history' && tab !== 'loco') {
      hookReset()
      setDemoState(null)
      setUploadedFile(null)
      if (previewUrl && !previewUrl.startsWith('data:')) {
        URL.revokeObjectURL(previewUrl)
      }
      setPreviewUrl(null)
      setDismissAlert(false)
    }
  }, [hookReset, previewUrl])

  // ── Reset / Upload another ─────────────────────────────────
  const handleReset = useCallback(() => {
    hookReset()
    setDemoState(null)
    setUploadedFile(null)
    if (previewUrl && !previewUrl.startsWith('data:')) {
      URL.revokeObjectURL(previewUrl)
    }
    setPreviewUrl(null)
    setDismissAlert(false)
  }, [hookReset, previewUrl])

  // ── Determine alert level ──────────────────────────────────
  const alertLevel = status === 'completed'
    ? (activeTab === 'image' ? imageResult?.alert_level : videoResult?.alert_level) ?? 'none'
    : null
  const alertMessage = status === 'completed'
    ? (activeTab === 'image' ? imageResult?.alert_message : videoResult?.alert_message) ?? ''
    : null

  const isProcessing = status === 'uploading' || status === 'processing'

  // ── Smooth Animated Telemetry Counters ────────────────────
  const criticalThreatsCount = history.filter((h) => h.alertLevel === 'danger').length
  const animatedInspections = useAnimatedCounter(history.length, 600)
  const animatedThreats = useAnimatedCounter(criticalThreatsCount, 600)

  return (
    <div className="min-h-screen enterprise-grid-bg pb-16 selection:bg-blue-600 selection:text-white">
      <Header
        status={activeTab === 'live' ? 'processing' : status}
        backendStatus={backendStatus}
        onRefreshBackend={checkBackend}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        theme={theme}
        resolvedTheme={resolvedTheme}
        onChangeTheme={setThemePreference}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">

        {/* ── 3-Module AI Navigation Bar (Distinct Module Icons) ── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="tablist" aria-label="AI Detection Modules">
          {[
            {
              id: 'animal',
              targetTab: 'image',
              isActive: activeTab !== 'traffic_sign' && activeTab !== 'traffic_signal',
              title: 'Animal Detection Console',
              subtitle: 'Track Wildlife & Perimeter AI',
              badge: 'YOLOv8n • 10 Classes',
              iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400',
              activeRing: 'border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 ring-1 ring-blue-600/20',
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <circle cx="9.2" cy="10" r="1" fill="currentColor" stroke="none" />
                  <circle cx="14.8" cy="10" r="1" fill="currentColor" stroke="none" />
                  <circle cx="12" cy="8.2" r="1" fill="currentColor" stroke="none" />
                  <path d="M9.5 14.2c.6-1.4 1.5-2 2.5-2s1.9.6 2.5 2c.4.8-.3 1.6-1.2 1.4-.9-.2-1.7-.2-2.6 0-.9.2-1.6-.6-1.2-1.4z" fill="currentColor" stroke="none" />
                </svg>
              ),
            },
            {
              id: 'traffic_sign',
              targetTab: 'traffic_sign',
              isActive: activeTab === 'traffic_sign',
              title: 'Railway Sign Recognition',
              subtitle: 'W/L, Speed, TSR Caution & Crossing',
              badge: 'YOLOv8 • 8 Rail Signs',
              iconBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/60 text-amber-600 dark:text-amber-400',
              activeRing: 'border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 ring-1 ring-blue-600/20',
              icon: (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                  <polygon points="12 3 21 19 3 19" />
                  <path d="M12 10v4" />
                  <circle cx="12" cy="16.5" r="0.8" fill="currentColor" stroke="none" />
                </svg>
              ),
            },
            {
              id: 'traffic_signal',
              targetTab: 'traffic_signal',
              isActive: activeTab === 'traffic_signal',
              title: 'Railway Signal Recognition',
              subtitle: '4-Aspect & Semaphore Signal AI',
              badge: 'YOLOv8 • 6 Signal Aspects',
              iconBg: 'bg-slate-900 dark:bg-slate-950 border-slate-700 text-white',
              activeRing: 'border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 ring-1 ring-blue-600/20',
              icon: (
                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
                  <rect x="7" y="1.5" width="10" height="21" rx="4" stroke="currentColor" strokeWidth="1.6" />
                  <circle cx="12" cy="5.5" r="1.5" fill="#f59e0b" />
                  <circle cx="12" cy="9.8" r="1.5" fill="#22c55e" />
                  <circle cx="12" cy="14.1" r="1.5" fill="#f59e0b" />
                  <circle cx="12" cy="18.4" r="1.5" fill="#ef4444" />
                </svg>
              ),
            },
          ].map((mod) => (
            <button
              key={mod.id}
              type="button"
              role="tab"
              aria-selected={mod.isActive}
              onClick={() => handleTabChange(mod.targetTab)}
              className={`enterprise-card p-3.5 flex items-center gap-3.5 text-left transition-all duration-150 cursor-pointer ${
                mod.isActive
                  ? mod.activeRing
                  : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/70'
              }`}
            >
              <div className={`w-11 h-11 rounded-xl border flex items-center justify-center flex-shrink-0 shadow-sm ${mod.iconBg}`}>
                {mod.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {mod.title}
                  </span>
                  {mod.isActive && (
                    <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 flex-shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {mod.subtitle}
                </p>
                <span className="inline-block mt-1 text-[10px] font-mono font-medium text-blue-700 dark:text-blue-400">
                  {mod.badge}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* ── Operational Quick Telemetry Strip (Enterprise KPI Tiles) ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="enterprise-card p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">FEED CHANNEL</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                {activeTab === 'image' ? 'Static Frame Sensor' : activeTab === 'video' ? 'Recorded CCTV Stream' : activeTab === 'live' ? 'Live Optical Stream' : activeTab === 'loco' ? 'Loco-Pilot DMI' : activeTab === 'traffic_sign' ? 'Railway Sign AI' : activeTab === 'traffic_signal' ? 'Railway Signal AI' : 'Audit Register'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              {activeTab === 'live' ? <Camera className="w-4 h-4 text-red-600 dark:text-red-400" /> : activeTab === 'loco' ? <Train className="w-4 h-4 text-blue-600 dark:text-blue-400" /> : activeTab === 'history' ? <History className="w-4 h-4 text-slate-600 dark:text-slate-400" /> : <Radio className="w-4 h-4" />}
            </div>
          </div>

          <div className="enterprise-card p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">NEURAL MODEL</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 font-mono">
                {activeTab === 'traffic_sign'
                  ? 'YOLOv8 Railway Sign Engine'
                  : activeTab === 'traffic_signal'
                  ? 'YOLOv8 Railway Signal Engine'
                  : 'YOLOv8 Edge Neural Engine'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>

          <div
            onClick={() => handleTabChange('history')}
            className="enterprise-card p-3.5 flex items-center justify-between cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 transition-colors"
            title="Open Historical Log"
          >
            <div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">INSPECTIONS AUDITED</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 font-mono">
                {animatedInspections} Verified Records
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300">
              <Train className="w-4 h-4" />
            </div>
          </div>

          <div
            onClick={() => handleTabChange('history')}
            className="enterprise-card p-3.5 flex items-center justify-between cursor-pointer hover:border-red-400 dark:hover:border-red-500 transition-colors"
            title="Inspect Critical Incidents in Audit Log"
          >
            <div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">PERIMETER HAZARDS</p>
              <p className="text-sm font-semibold text-red-600 dark:text-red-400 mt-0.5 font-mono">
                {animatedThreats} Flagged Threats
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-red-600 dark:text-red-400">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* ── View Switcher: Dedicated History Tab OR Dedicated Loco-Pilot DMI OR Standard Workspace with Fluid Transition ── */}
        <div key={activeTab} className="animate-fade-in transition-all duration-300">
        {activeTab === 'history' ? (
          /* Full Dedicated History Tab View */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => handleTabChange('image')}
                className="btn-secondary text-xs py-1.5 px-3 font-mono"
              >
                ← Return to Live Surveillance Console
              </button>
            </div>
            <HistorySection
              history={history}
              onClear={() => setHistory([])}
              isFullView={true}
            />
          </div>
        ) : activeTab === 'loco' ? (
          /* Dedicated Loco-Pilot In-Cab Driver Machine Interface (DMI) View */
          <LocoPilotSection
            onExitToConsole={() => handleTabChange('image')}
            soundEnabled={soundEnabled}
          />
        ) : activeTab === 'traffic_sign' ? (
          /* Independent AI Module 01: Traffic Sign Detection & Recognition */
          <TrafficSignSection
            backendOnline={backendOnline}
            soundEnabled={soundEnabled}
          />
        ) : activeTab === 'traffic_signal' ? (
          /* Independent AI Module 02: Traffic Signal Detection & Aspect Recognition */
          <TrafficSignalSection
            backendOnline={backendOnline}
            soundEnabled={soundEnabled}
          />
        ) : (
          /* Standard Multi-Column Workspace Grid */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* ── Left Column: Controls & Configuration (5 cols) ── */}
            <div className="lg:col-span-5 space-y-5">
              <UploadSection
                activeTab={activeTab}
                onTabChange={handleTabChange}
                onFileSelect={handleFileSelect}
                onSelectDemo={handleSelectDemo}
                disabled={isProcessing}
              />

              <DetectionSettings
                settings={settings}
                onChange={updateSettings}
                disabled={isProcessing}
              />

              {activeTab === 'image' && (
                <DangerZoneConfig
                  imagePreviewUrl={previewUrl}
                  dangerZone={settings.dangerZone}
                  onZoneChange={(zone) => updateSettings({ dangerZone: zone })}
                  disabled={isProcessing}
                />
              )}
            </div>

            {/* ── Right Column: Visual Telemetry & Alerts (7 cols) ─ */}
            <div className="lg:col-span-7 space-y-5">

              {/* LIVE CAMERA MODE */}
              {activeTab === 'live' ? (
                <div className="space-y-4">
                  {liveAlert.level !== 'none' && (
                    <AlertSection
                      alertLevel={liveAlert.level}
                      alertMessage={liveAlert.message}
                      onDismiss={() => setLiveAlert({ level: 'none', message: '' })}
                    />
                  )}
                  <LiveCameraSection
                    settings={settings}
                    backendOnline={backendOnline}
                    soundEnabled={soundEnabled}
                    onAlertChange={(lvl, msg) => {
                      setLiveAlert({ level: lvl, message: msg })
                      if (lvl !== lastLiveAlertRef.current) {
                        lastLiveAlertRef.current = lvl
                        if (lvl === 'danger' || lvl === 'warning') {
                          setHistory((prev) => [
                            {
                              id: Date.now(),
                              filename: 'Live Camera Optical Feed',
                              type: 'live',
                              timestamp: new Date().toISOString(),
                              alertLevel: lvl,
                              count: 1,
                            },
                            ...prev.slice(0, 99),
                          ])
                        }
                      }
                    }}
                  />
                </div>
              ) : (
                <>
                  {/* Emergency Alert Banner */}
                  {!dismissAlert && (status === 'completed' || status === 'error') && (
                    <AlertSection
                      alertLevel={alertLevel}
                      alertMessage={alertMessage}
                      error={error}
                      onDismiss={() => setDismissAlert(true)}
                    />
                  )}

                  {/* Results Inspection View */}
                  <ResultsSection
                    activeTab={activeTab}
                    status={status}
                    imageResult={imageResult}
                    videoResult={videoResult}
                    videoJob={videoJob}
                    uploadPct={uploadPct}
                    previewUrl={previewUrl}
                    onReset={handleReset}
                  />

                  {/* Standby / Idle Welcome Hero (Minimal Enterprise Operations Center) */}
                  {status === 'idle' && (
                    <div className="enterprise-card p-6 sm:p-8 space-y-6">
                      {/* Institutional Sector Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900/60">
                              Active Sector Monitoring
                            </span>
                            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              Sector ID: CORRIDOR-WILDLIFE-SEC04
                            </span>
                          </div>
                          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1">
                            Autonomous Track Obstruction & Wildlife Safety Console
                          </h3>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 self-start sm:self-auto">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span className="font-semibold">CORRIDOR CLEAR • SENSORS NOMINAL</span>
                        </div>
                      </div>

                      {/* Technical Corridor Architectural Schematic */}
                      <div className="p-5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-4">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
                          <span>SECTOR SCHEMATIC: KM 142.000 — KM 145.000</span>
                          <span>DETECTION HORIZON: 2,400 METERS</span>
                        </div>

                        {/* Geometric Track Clearance Visualization */}
                        <div className="relative h-20 bg-white dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800 overflow-hidden flex items-center justify-center">
                          {/* Embankment & Danger Zone Guides */}
                          <div className="absolute inset-x-0 h-8 bg-blue-50/50 dark:bg-blue-950/20 border-y border-dashed border-blue-300 dark:border-blue-800" />
                          <div className="absolute inset-x-0 h-4 bg-slate-100 dark:bg-slate-900 border-y border-slate-300 dark:border-slate-700 flex items-center justify-around">
                            {/* Track sleepers */}
                            {[...Array(24)].map((_, i) => (
                              <div key={i} className="w-1 h-full bg-slate-300 dark:bg-slate-700" />
                            ))}
                          </div>
                          {/* Steel Rails */}
                          <div className="absolute inset-x-0 top-1/2 -translate-y-2 h-0.5 bg-slate-400 dark:bg-slate-500 shadow-sm" />
                          <div className="absolute inset-x-0 top-1/2 translate-y-2 h-0.5 bg-slate-400 dark:bg-slate-500 shadow-sm" />

                          {/* Locomotive Position Icon */}
                          <div className="absolute left-6 z-10 flex items-center gap-2 bg-blue-600 text-white text-[11px] font-mono px-2 py-0.5 rounded shadow-sm">
                            <Train className="w-3.5 h-3.5" />
                            <span>LOCO WAP-7</span>
                          </div>

                          {/* Optical Horizon Line */}
                          <div className="absolute right-6 flex items-center gap-1.5 text-xs font-mono text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span>OPTICAL HORIZON CLEAR</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                          <span>Chainage: Up-Line KM 142.850</span>
                          <span>Braking Margin: +1,580m (Full Emergency Buffer)</span>
                          <span>Speed Permitted: 120 km/h</span>
                        </div>
                      </div>

                      {/* 3-Column Operational Safety Systems Status */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
                          <p className="text-[11px] font-mono text-blue-700 dark:text-blue-400 font-bold uppercase">
                            1. Neural Vision Engine
                          </p>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            YOLOv8 Real-Time Tensor Model
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Detects 10 protected wildlife and livestock classes with dynamic bounding confidence.
                          </p>
                        </div>

                        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
                          <p className="text-[11px] font-mono text-blue-700 dark:text-blue-400 font-bold uppercase">
                            2. Danger Perimeter Filter
                          </p>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            Polygon Ballast Envelope
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Differentiates between animals grazing harmlessly in distance vs critical track incursions.
                          </p>
                        </div>

                        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
                          <p className="text-[11px] font-mono text-blue-700 dark:text-blue-400 font-bold uppercase">
                            3. Driver & Kavach Advisory
                          </p>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            Automatic Braking & Deterrents
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Integrated with Indian Railways "Plan Bee" audio deterrent and dynamic stopping curves.
                          </p>
                        </div>
                      </div>

                      {/* Instructions / Next Action Guidance */}
                      <div className="p-3 rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                        <span>
                          <strong>Ready for Analysis:</strong> Select an input frame or video feed on the left, or test a standard benchmark scenario to view AI detection metrics.
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Bottom History Preview (always visible under results on monitor mode) */}
              <HistorySection
                history={history}
                onClear={() => setHistory([])}
              />
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  )
}
