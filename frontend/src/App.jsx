import { useState, useEffect, useCallback, useRef } from 'react'
import { getHealth, getApiBaseUrl } from './services/api'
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
import { ShieldAlert, Zap, Radio, Train, Camera, History } from 'lucide-react'

// Default danger zone — horizontal strip 35–65% of image height
const DEFAULT_ZONE = [
  { x: 0, y: 35 }, { x: 100, y: 35 },
  { x: 100, y: 65 }, { x: 0, y: 65 },
]

export default function App() {
  // ── Dynamic Theme Management (Dark / Light Mode) ───────────
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('railvision_theme') || 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('railvision_theme', theme)
      if (theme === 'light') {
        document.documentElement.classList.add('light')
        document.documentElement.classList.remove('dark')
      } else {
        document.documentElement.classList.add('dark')
        document.documentElement.classList.remove('light')
      }
    } catch (e) {
      console.warn('Could not save theme preference', e)
    }
  }, [theme])

  // ── Backend health & cold-start wake-up manager ─────────────
  // 'online' | 'waking_up' | 'offline'
  const [backendStatus, setBackendStatus] = useState('waking_up')
  const failCountRef = useRef(0)

  const checkBackend = useCallback(async (isManual = false) => {
    try {
      // 30s timeout on manual or waking check to allow Render free tier container spin-up
      const timeout = isManual || backendStatus === 'waking_up' ? 30000 : 15000
      await getHealth(timeout)
      setBackendStatus('online')
      failCountRef.current = 0
    } catch (err) {
      // If error is timeout or 502/503 (Render waking up from sleep)
      const isRenderSpinup =
        err.code === 'ECONNABORTED' ||
        err.response?.status === 502 ||
        err.response?.status === 503 ||
        err.message?.includes('Network Error')

      if (isRenderSpinup || failCountRef.current < 2) {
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

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      if (soundEnabled) playSound('ping', true)
      return next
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
      await runImageDetection(file, settings)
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
    <div className="min-h-screen rail-grid-bg pb-16 selection:bg-cyan-500 selection:text-navy-950 theme-transition">
      <Header
        status={activeTab === 'live' ? 'processing' : status}
        backendStatus={backendStatus}
        onRefreshBackend={checkBackend}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">

        {/* ── Operational Quick Telemetry Strip ──────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="glass-card p-3 sm:p-4 flex items-center justify-between border-navy-700/60 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
            <div>
              <p className="text-[11px] font-mono text-slate-400">SURVEILLANCE MODE</p>
              <p className="text-sm sm:text-base font-bold text-slate-200 mt-0.5">
                {activeTab === 'image' ? 'Static Frame Sensor' : activeTab === 'video' ? 'Recorded Stream' : activeTab === 'live' ? 'Live Optical Feed' : activeTab === 'loco' ? 'Loco-Pilot Cab DMI' : 'Audit Log'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-cyan-400">
              {activeTab === 'live' ? <Camera className="w-4 h-4 text-red-400 animate-pulse" /> : activeTab === 'loco' ? <Train className="w-4 h-4 text-cyan-400 animate-pulse" /> : activeTab === 'history' ? <History className="w-4 h-4 text-amber-400" /> : <Radio className="w-4 h-4 animate-pulse" />}
            </div>
          </div>

          <div className="glass-card p-3 sm:p-4 flex items-center justify-between border-navy-700/60 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
            <div>
              <p className="text-[11px] font-mono text-slate-400">NEURAL ENGINE</p>
              <p className="text-sm sm:text-base font-bold text-cyan-400 mt-0.5">
                YOLOv8 Nano
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>

          <div
            onClick={() => handleTabChange('history')}
            className="glass-card p-3 sm:p-4 flex items-center justify-between border-navy-700/60 cursor-pointer hover:border-cyan-500/50 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98] transition-all duration-200"
            title="Click to view full History"
          >
            <div>
              <p className="text-[11px] font-mono text-slate-400">INSPECTIONS LOGGED</p>
              <p className="text-sm sm:text-base font-bold text-slate-200 mt-0.5 font-mono">
                {animatedInspections} Scan{animatedInspections !== 1 ? 's' : ''}
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Train className="w-4 h-4" />
            </div>
          </div>

          <div
            onClick={() => handleTabChange('history')}
            className="glass-card p-3 sm:p-4 flex items-center justify-between border-navy-700/60 cursor-pointer hover:border-red-500/50 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98] transition-all duration-200"
            title="Click to view Critical Threats in History"
          >
            <div>
              <p className="text-[11px] font-mono text-slate-400">THREATS FLAGGED</p>
              <p className="text-sm sm:text-base font-bold text-red-400 mt-0.5 font-mono">
                {animatedThreats} Critical
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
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

                  {/* Standby / Idle Welcome Hero */}
                  {status === 'idle' && (
                    <div className="glass-card p-6 sm:p-10 flex flex-col items-center justify-center gap-6 text-center min-h-[420px] relative overflow-hidden border border-slate-200 dark:border-navy-700/80 shadow-2xl">
                      {/* Interactive Radar Surveillance HUD Scanner */}
                      <div className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-full border border-cyan-500/30 flex items-center justify-center bg-slate-900/90 dark:bg-navy-950/80 shadow-[0_0_30px_rgba(6,182,212,0.15)] overflow-hidden">
                        {/* Concentric distance range rings */}
                        <div className="absolute w-36 h-36 sm:w-40 sm:h-40 rounded-full border border-cyan-500/20 pointer-events-none" />
                        <div className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full border border-cyan-500/25 pointer-events-none" />
                        <div className="absolute w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-cyan-500/30 pointer-events-none" />

                        {/* Crosshairs */}
                        <div className="absolute inset-x-0 top-1/2 h-px bg-cyan-500/25 -translate-y-1/2 pointer-events-none" />
                        <div className="absolute inset-y-0 left-1/2 w-px bg-cyan-500/25 -translate-x-1/2 pointer-events-none" />

                        {/* Radar sweep beam */}
                        <div className="absolute inset-0 radar-sweep-beam rounded-full pointer-events-none" />

                        {/* Pulsing Sonar Rings */}
                        <div className="absolute inset-0 rounded-full border border-cyan-400/30 animate-sonar pointer-events-none" />

                        {/* Track path guidelines */}
                        <div className="absolute top-0 bottom-0 w-8 border-x border-dashed border-cyan-500/20 pointer-events-none" />

                        {/* Periodic Blips on Grid (Simulated monitored zones) */}
                        <div className="absolute top-8 right-12 w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
                        <div className="absolute bottom-10 left-10 w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee] animate-ping" />

                        {/* Center Locomotive Core Sensor */}
                        <div className="relative z-10 w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-cyan-400/50 flex items-center justify-center bg-navy-900/90 shadow-glow-cyan">
                          <Train className="w-7 h-7 sm:w-8 sm:h-8 text-cyan-400" />
                        </div>

                        {/* Range labels */}
                        <span className="absolute top-2 right-4 text-[9px] font-mono text-cyan-400/70 font-bold select-none">2.4 KM</span>
                        <span className="absolute bottom-2 left-4 text-[9px] font-mono text-cyan-400/70 font-bold select-none">SECTOR-4</span>
                      </div>

                      {/* Header and description */}
                      <div className="space-y-2 max-w-lg">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-xs font-mono font-semibold">
                          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                          <span>360° AI OPTICAL RADAR STANDBY</span>
                        </div>
                        <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-wide font-sans">
                          Railway Safety Surveillance Console
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed font-sans">
                          Real-time autonomous track monitoring. Upload track footage, switch to{' '}
                          <strong className="text-cyan-600 dark:text-cyan-400 font-semibold">Live Cam</strong> to stream from your mobile rear or USB camera, or select a
                          <strong className="text-cyan-600 dark:text-cyan-400 font-semibold"> Benchmark Scenario</strong> to evaluate instant YOLOv8 fauna classification and collision risk assessment.
                        </p>
                      </div>

                      {/* Quick start feature pills with hover lift */}
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <span className="text-[11px] font-mono px-3 py-1.5 rounded-full bg-slate-100 dark:bg-navy-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-navy-700 shadow-sm hover:-translate-y-0.5 transition-transform cursor-default">
                          📱 Mobile Rear Camera Support
                        </span>
                        <span className="text-[11px] font-mono px-3 py-1.5 rounded-full bg-slate-100 dark:bg-navy-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-navy-700 shadow-sm hover:-translate-y-0.5 transition-transform cursor-default">
                          ⚡ 10 Animal Classes Supported
                        </span>
                        <span className="text-[11px] font-mono px-3 py-1.5 rounded-full bg-slate-100 dark:bg-navy-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-navy-700 shadow-sm hover:-translate-y-0.5 transition-transform cursor-default">
                          📜 Persistent Audit History Log
                        </span>
                        <span className="text-[11px] font-mono px-3 py-1.5 rounded-full bg-slate-100 dark:bg-navy-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-navy-700 shadow-sm hover:-translate-y-0.5 transition-transform cursor-default">
                          🛡️ Kavach Interoperability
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
