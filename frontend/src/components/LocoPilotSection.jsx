import { useState, useEffect, useRef } from 'react'
import {
  Train, Gauge, AlertTriangle, ShieldCheck, Volume2, ShieldAlert,
  ArrowRight, Radio, Compass, MapPin, Zap, RefreshCw, Eye, CheckCircle2,
  ChevronRight, Activity, BellRing
} from 'lucide-react'
import { playSound } from '../utils/audioAlert'
import { DEMO_SCENARIOS } from '../utils/demoScenarios'

export default function LocoPilotSection({ onExitToConsole, soundEnabled = true }) {
  // ── Locomotive In-Cab State ──────────────────────────────
  const [speed, setSpeed] = useState(120) // km/h
  const [maxPermittedSpeed] = useState(130) // km/h
  const [isBraking, setIsBraking] = useState(false)
  const [scenarioIdx, setScenarioIdx] = useState(0) // 0: Elephant, 1: Cattle, 2: Dog, 3: Clear
  const [hornActive, setHornActive] = useState(false)
  const [beeActive, setBeeActive] = useState(false)
  const [ultrasonicActive, setUltrasonicActive] = useState(false)
  const [deterrentStatus, setDeterrentStatus] = useState(null)
  const [kavachAck, setKavachAck] = useState(false)
  const [obstacleDistance, setObstacleDistance] = useState(1850) // meters ahead

  const currentScenario = DEMO_SCENARIOS[scenarioIdx] ?? DEMO_SCENARIOS[0]
  const detections = currentScenario.result.detections ?? []
  const hasDanger = detections.some(d => d.in_danger_zone)
  const hasWarning = !hasDanger && detections.length > 0
  const isClear = detections.length === 0

  // ── Physics Calculations ──────────────────────────────────
  // Emergency Stopping Distance formula: d = v^2 / (2a) + v * t_reaction
  // v in m/s = speed / 3.6
  // a = 0.85 m/s^2 (full emergency pneumatic brake deceleration for 1,200t rake)
  // t_reaction = 2.0 s (driver reaction & air brake propagation buffer)
  const v_ms = speed / 3.6
  const deceleration_a = 0.85
  const t_reaction = 2.0
  const brakingDistance_m = Math.round((v_ms * v_ms) / (2 * deceleration_a))
  const reactionDistance_m = Math.round(v_ms * t_reaction)
  const requiredStoppingDistance_m = speed > 0 ? (brakingDistance_m + reactionDistance_m) : 0
  const stoppingMargin_m = isClear ? 2400 : Math.max(0, obstacleDistance - requiredStoppingDistance_m)
  const marginIsSafe = isClear || stoppingMargin_m > 300

  // ── Smooth Deceleration when Emergency Brake is Pressed ──
  useEffect(() => {
    let timer = null
    if (isBraking && speed > 0) {
      timer = setInterval(() => {
        setSpeed(prev => {
          if (prev <= 4) {
            setIsBraking(false)
            return 0
          }
          return Math.round(prev - 6) // Smooth deceleration curve
        })
      }, 200)
    }
    return () => clearInterval(timer)
  }, [isBraking, speed])

  // Trigger audio alert on danger change
  useEffect(() => {
    if (hasDanger && !kavachAck) {
      playSound('danger', soundEnabled)
    } else if (hasWarning && !kavachAck) {
      playSound('warning', soundEnabled)
    }
  }, [hasDanger, hasWarning, kavachAck, soundEnabled])

  // Handle Horn Press
  const handleHorn = () => {
    setHornActive(true)
    playSound('horn', soundEnabled)
    setDeterrentStatus("🎺 High-Intensity Dual-Tone Locomotive Air Horn sounded.")
    setTimeout(() => setHornActive(false), 900)
  }

  // Handle Indian Railways "Plan Bee" Acoustic Deterrent
  const handleBeeSound = () => {
    setBeeActive(true)
    playSound('bee', soundEnabled)
    setDeterrentStatus("🐝 'Plan Bee' Active: Broadcasting honey bee swarm acoustic deterrent (220 Hz modulated). Elephants retreating into forest.")
    setTimeout(() => {
      setBeeActive(false)
    }, 1800)
    // If elephant scenario is active, simulate elephants clearing track after 2.5s
    if (scenarioIdx === 0) {
      setTimeout(() => {
        setDeterrentStatus("✅ Track Cleared: Elephant herd successfully retreated off ballast path into forest! Track line speed authorized.")
        setScenarioIdx(3) // Switch to Clear Track!
        setObstacleDistance(2400)
      }, 2600)
    }
  }

  // Handle High-Frequency Ultrasonic Repellent Pulse
  const handleUltrasonicSound = () => {
    setUltrasonicActive(true)
    playSound('ultrasonic', soundEnabled)
    setDeterrentStatus("🔊 Ultrasonic Pulse Active: Broadcasting high-frequency sweep (2.8–4.4 kHz) to disperse cattle/canines.")
    setTimeout(() => {
      setUltrasonicActive(false)
    }, 1200)
    // If cattle or dog scenario is active, simulate clearing track after 2s
    if (scenarioIdx === 1 || scenarioIdx === 2) {
      setTimeout(() => {
        setDeterrentStatus("✅ Embankment Cleared: Animals dispersed off track corridor. Normal traction restored.")
        setScenarioIdx(3)
        setObstacleDistance(2400)
      }, 2000)
    }
  }

  // Handle Emergency Brake Press
  const handleEmergencyBrake = () => {
    setIsBraking(true)
    playSound('brake', soundEnabled)
    setDeterrentStatus("🛑 Emergency Service Brake Applied: Full pneumatic cylinder pressure vented. Smooth stopping curve active.")
  }

  // Reset / Line Clear
  const handleAccelerate = (targetSpeed = 120) => {
    setIsBraking(false)
    setSpeed(targetSpeed)
    setKavachAck(false)
    setDeterrentStatus(null)
  }

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* ── Top Loco-Pilot Tactical Header ──────────────────────── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-navy-700/80 shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-cyan-500 flex items-center justify-center text-white shadow-glow-cyan flex-shrink-0">
            <Train className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-500/20 text-cyan-300 border border-blue-500/30">
                LOCOMOTIVE CAB DMI
              </span>
              <span className="text-xs text-slate-400 font-mono">WAP-7 #30482</span>
              <span className="text-slate-600">•</span>
              <span className="text-xs text-emerald-400 font-mono font-bold flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                KAVACH ATP LINK: ONLINE
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white tracking-wide mt-0.5">
              Loco-Pilot Autonomous Collision Advisory Console
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onExitToConsole && (
            <button
              onClick={onExitToConsole}
              className="btn-secondary text-xs py-2 px-3.5 font-mono"
            >
              ← Station Master Console
            </button>
          )}
        </div>
      </div>

      {/* ── Signal Aspect & Critical Driver Action Banner ────────── */}
      <div className={`p-4 rounded-2xl border transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl ${
        hasDanger
          ? 'bg-red-950/80 border-red-500/80 shadow-glow-red animate-pulse-slow'
          : hasWarning
          ? 'bg-amber-950/70 border-amber-500/70 shadow-glow-amber'
          : 'bg-emerald-950/60 border-emerald-500/60 shadow-glow-green'
      }`}>
        <div className="flex items-center gap-3.5">
          {/* Railway 3-Aspect Signal Lamp */}
          <div className="flex flex-col gap-1 p-2 bg-black/90 rounded-xl border border-slate-700/80 shadow-inner">
            <div className={`w-4 h-4 rounded-full ${hasDanger ? 'bg-red-500 shadow-glow-red animate-ping' : 'bg-red-950'}`} />
            <div className={`w-4 h-4 rounded-full ${hasWarning ? 'bg-amber-400 shadow-glow-amber' : 'bg-amber-950'}`} />
            <div className={`w-4 h-4 rounded-full ${isClear ? 'bg-emerald-400 shadow-glow-green' : 'bg-emerald-950'}`} />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded tracking-wider uppercase ${
                hasDanger ? 'bg-red-600 text-white' : hasWarning ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
              }`}>
                {hasDanger ? '🛑 EMERGENCY STOP ADVISORY' : hasWarning ? '⚠️ CAUTION RESTRICTION' : '✅ LINE CLEAR — TRACK SECURE'}
              </span>
              <span className="text-slate-400 text-xs font-mono">SECTOR KM 142.8 • UP-TRACK</span>
            </div>

            <p className="text-base sm:text-lg font-black text-white mt-1">
              {hasDanger
                ? 'CRITICAL OBSTRUCTION: FAUNA DETECTED WITHIN BALLAST PATH AHEAD!'
                : hasWarning
                ? 'CAUTION: ANIMAL GRAZING ADJACENT TO TRACK EMBANKMENT'
                : 'NO ANIMALS ARE DETECTED: TRACK VELOCITY 120 KM/H AUTHORIZED'}
            </p>
            <p className="text-xs text-slate-300 font-mono mt-0.5">
              {hasDanger
                ? 'Pneumatic emergency brake protocol active. Safe stopping buffer available.'
                : hasWarning
                ? 'Sound acoustic horn pulse. Maintain enhanced forward vigilance.'
                : 'Corridor clear of wildlife impediments. All trackside nodes reporting normal.'}
            </p>
          </div>
        </div>

        {/* Tactical In-Cab Driver Controls */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          {/* Plan Bee Deterrent Button */}
          <button
            onClick={handleBeeSound}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold font-mono transition-all flex items-center gap-2 shadow-lg active:scale-95 ${
              beeActive
                ? 'bg-amber-400 text-slate-950 scale-105 shadow-glow-amber animate-bounce'
                : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 hover:bg-yellow-500/30'
            }`}
            title="Trigger Indian Railways 'Plan Bee' Honey Bee Swarm Bio-Acoustic Deterrent to disperse elephants"
          >
            <span>🐝</span>
            <span>{beeActive ? 'PLAN BEE ACTIVE…' : 'PLAN BEE (SWARM)'}</span>
          </button>

          {/* Ultrasonic Pulse Button */}
          <button
            onClick={handleUltrasonicSound}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold font-mono transition-all flex items-center gap-2 shadow-lg active:scale-95 ${
              ultrasonicActive
                ? 'bg-cyan-400 text-slate-950 scale-105 shadow-glow-cyan'
                : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25'
            }`}
            title="Broadcast Ultrasonic Acoustic Pulse (2.8–4.4 kHz) for Cattle and Canines"
          >
            <span>🔊</span>
            <span>{ultrasonicActive ? 'ULTRASONIC PULSE…' : 'ULTRASONIC PULSE'}</span>
          </button>

          {/* Locomotive Train Horn */}
          <button
            onClick={handleHorn}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold font-mono transition-all flex items-center gap-2 shadow-lg active:scale-95 ${
              hornActive
                ? 'bg-amber-400 text-slate-950 scale-105 shadow-glow-amber'
                : 'bg-navy-800 text-amber-300 border border-amber-500/40 hover:bg-navy-700'
            }`}
            title="Sound High-Intensity Dual-Tone Locomotive Wildlife Deterrent Horn"
          >
            <Volume2 className={`w-4 h-4 ${hornActive ? 'animate-ping' : ''}`} />
            <span>{hornActive ? '🎺 HORN BLASTING…' : '🎺 AIR HORN'}</span>
          </button>

          {hasDanger && (
            <button
              onClick={handleEmergencyBrake}
              disabled={speed === 0 || isBraking}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold font-mono transition-all flex items-center gap-2 shadow-glow-red active:scale-95 ${
                isBraking
                  ? 'bg-red-700 text-white animate-pulse'
                  : 'bg-red-600 hover:bg-red-500 text-white'
              }`}
              title="Apply Emergency Pneumatic Air Brakes"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{isBraking ? '🛑 BRAKING…' : '🛑 SERVICE BRAKE'}</span>
            </button>
          )}

          {speed === 0 && (
            <button
              onClick={() => handleAccelerate(120)}
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold font-mono bg-emerald-600 hover:bg-emerald-500 text-white transition-all flex items-center gap-2 shadow-glow-green"
            >
              <RefreshCw className="w-4 h-4" />
              <span>RELEASE BRAKES</span>
            </button>
          )}

          {!kavachAck && (hasDanger || hasWarning) && (
            <button
              onClick={() => setKavachAck(true)}
              className="px-3 py-2.5 rounded-xl text-xs font-mono font-bold bg-navy-800 hover:bg-navy-700 text-slate-300 border border-navy-600"
              title="Acknowledge Kavach In-Cab Warning"
            >
              ACK
            </button>
          )}
        </div>
      </div>

      {/* Real-Time Wildlife Deterrent Acoustic Feedback Ribbon */}
      {deterrentStatus && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-mono text-amber-200 flex items-center justify-between shadow-lg animate-fade-in">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping"></span>
            <span className="font-semibold">{deterrentStatus}</span>
          </div>
          <button
            onClick={() => setDeterrentStatus(null)}
            className="text-slate-400 hover:text-white text-xs px-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Main Dual Telemetry Columns: Speedometer & Stopping Distance + Forward Track Cam ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Left Column (5 cols): Loco-Pilot Flight Telemetry & Physics */}
        <div className="lg:col-span-5 space-y-4">

          {/* Speedometer Gauge Card */}
          <div className="glass-card p-5 border border-navy-700/80 shadow-2xl relative overflow-hidden bg-slate-950/90">
            <div className="flex items-center justify-between pb-3 border-b border-navy-800">
              <span className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-cyan-400" />
                <span>DYNAMIC LOCOMOTIVE SPEEDOMETER</span>
              </span>
              <span className="text-xs font-mono text-cyan-400">MPS: {maxPermittedSpeed} KM/H</span>
            </div>

            <div className="py-6 flex flex-col items-center justify-center relative">
              <div className="text-6xl sm:text-7xl font-black font-mono tracking-tight text-white flex items-baseline gap-2">
                <span>{speed}</span>
                <span className="text-lg font-bold text-slate-400 tracking-normal font-sans">km/h</span>
              </div>

              <div className="flex items-center gap-3 mt-3 text-xs font-mono">
                <span className="text-slate-400">Velocity: {(v_ms).toFixed(1)} m/s</span>
                <span className="text-slate-600">•</span>
                <span className={isBraking ? 'text-red-400 font-bold animate-pulse' : 'text-emerald-400'}>
                  {isBraking ? 'DECELERATING (-0.85 m/s²)' : 'CRUISING VELOCITY'}
                </span>
              </div>

              {/* Speed Adjustment Slider (For Live Demo Evaluation) */}
              <div className="w-full mt-6 pt-4 border-t border-navy-800/80">
                <div className="flex justify-between items-center text-xs font-mono text-slate-400 mb-1.5">
                  <span>Interactive Speed Regulator (Demo Slider):</span>
                  <span className="text-cyan-400 font-bold">{speed} km/h</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="160"
                  value={speed}
                  disabled={isBraking}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full h-2 bg-navy-900 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Emergency Stopping Distance (ESD) Physics Computer */}
          <div className="glass-card p-5 border border-navy-700/80 shadow-2xl space-y-4 bg-slate-950/90">
            <div className="flex items-center justify-between pb-2 border-b border-navy-800">
              <span className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span>EMERGENCY STOPPING DISTANCE (ESD)</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                PHYSICS ACTIVE
              </span>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className="flex justify-between items-center p-2.5 rounded-xl bg-navy-900/60 border border-navy-800">
                <span className="text-slate-400">Required Full Stop Distance (ESD):</span>
                <span className="text-base font-bold text-amber-300">{requiredStoppingDistance_m} meters</span>
              </div>

              <div className="flex justify-between items-center p-2.5 rounded-xl bg-navy-900/60 border border-navy-800">
                <span className="text-slate-400">Optical Detection Horizon:</span>
                <span className="text-base font-bold text-cyan-300">2,400 meters</span>
              </div>

              <div className="flex justify-between items-center p-2.5 rounded-xl bg-navy-900/60 border border-navy-800">
                <span className="text-slate-400">Net Loco-Pilot Safety Buffer:</span>
                <span className={`text-base font-bold ${marginIsSafe ? 'text-emerald-400' : 'text-red-400'}`}>
                  +{stoppingMargin_m} meters ({marginIsSafe ? 'SAFE STOP ACHIEVABLE' : 'CRITICAL'})
                </span>
              </div>
            </div>

            {/* Visual Margin Bar */}
            <div className="pt-2">
              <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                <span>0m (Loco)</span>
                <span>Driver Eye (300m)</span>
                <span>Required ({requiredStoppingDistance_m}m)</span>
                <span>AI Horizon (2,400m)</span>
              </div>
              <div className="h-3 bg-navy-900 rounded-full overflow-hidden flex border border-navy-700">
                {/* Driver headlight range */}
                <div style={{ width: '12.5%' }} className="bg-red-500/80" title="Human Driver Night Vision (300m)" />
                {/* Required Stopping Distance */}
                <div style={{ width: `${Math.min(100, Math.max(0, (requiredStoppingDistance_m / 2400) * 100 - 12.5))}%` }} className="bg-amber-400" title="Required Stopping Distance" />
                {/* Safe Stopping Buffer */}
                <div style={{ width: `${Math.max(0, 100 - (requiredStoppingDistance_m / 2400) * 100)}%` }} className="bg-emerald-500/90" title="RailVision AI Safety Margin Buffer" />
              </div>
              <p className="text-[10px] text-slate-400 font-mono mt-1.5 flex items-center justify-between">
                <span>🔴 Driver Headlight (300m)</span>
                <span>🟡 Full Brake Run ({requiredStoppingDistance_m}m)</span>
                <span className="text-emerald-400 font-bold">🟢 AI Safe Buffer (+{stoppingMargin_m}m)</span>
              </p>
            </div>
          </div>
        </div>

        {/* Right Column (7 cols): Forward Optical Viewport & Interactive Scenarios */}
        <div className="lg:col-span-7 space-y-4">

          {/* Forward Track Camera Viewport */}
          <div className="glass-card p-4 sm:p-5 border border-navy-700/80 shadow-2xl relative bg-slate-950/90 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="badge bg-navy-900 text-cyan-300 border border-navy-700 text-xs font-mono flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
                  <span>FORWARD CAB OPTICAL FEED • CAM-01</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">1080p • 60 FPS EQUIV</span>
              </div>

              <div className="flex items-center gap-1 text-xs font-mono">
                <span className="text-slate-400">RANGE:</span>
                <span className="text-cyan-400 font-bold">~{obstacleDistance}m</span>
              </div>
            </div>

            {/* Viewport Image with Reticle Overlay */}
            <div className="relative rounded-2xl overflow-hidden border border-navy-700 bg-slate-950 flex items-center justify-center min-h-[340px] max-h-[440px]">
              <img
                src={currentScenario.imageUrl}
                alt="Locomotive forward track view"
                className="w-full h-full object-contain max-h-[440px]"
              />

              {/* Centerline Crosshair HUD Reticle */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-16 h-16 border border-cyan-400/30 rounded-full flex items-center justify-center">
                  <div className="w-2 h-2 bg-cyan-400/80 rounded-full"></div>
                </div>
                {/* Horizontal & Vertical Crosshair Lines */}
                <div className="absolute top-0 bottom-0 w-[1px] bg-cyan-400/15"></div>
                <div className="absolute left-0 right-0 h-[1px] bg-cyan-400/15"></div>
              </div>

              {/* Status Stamp on Viewport */}
              <div className="absolute top-3 left-3 pointer-events-none">
                <div className={`px-3 py-1 rounded-lg font-mono text-xs font-bold border backdrop-blur-md shadow-lg ${
                  hasDanger
                    ? 'bg-red-600/90 text-white border-red-400 shadow-glow-red animate-pulse'
                    : hasWarning
                    ? 'bg-amber-500/90 text-slate-950 border-amber-300 shadow-glow-amber'
                    : 'bg-emerald-500/90 text-slate-950 border-emerald-300'
                }`}>
                  {hasDanger ? '⚠️ TARGET IN TRACK PATH' : hasWarning ? '🔔 PERIMETER CAUTION' : '✅ LINE CLEAR • NO ANIMALS'}
                </div>
              </div>

              <div className="absolute bottom-3 left-3 right-3 pointer-events-none flex items-center justify-between text-[11px] font-mono text-slate-300 bg-slate-950/80 p-2 rounded-xl border border-navy-800 backdrop-blur-md">
                <span>GPS: 28°36'50.2"N 77°12'32.4"E</span>
                <span className="text-cyan-400">SECTOR: NR-DELHI-AGRA-CORRIDOR-04</span>
                <span>YOLOv8 INFERENCE: 32ms</span>
              </div>
            </div>

            {/* Scenario Switcher Tabs */}
            <div className="pt-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2">
                <span>Simulate Corridor Scenarios for Judges:</span>
                <span className="text-cyan-400">Click to switch test</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  onClick={() => { setScenarioIdx(3); setObstacleDistance(2400); }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    scenarioIdx === 3
                      ? 'bg-emerald-600 text-white border-emerald-400 shadow-glow-green font-bold'
                      : 'bg-navy-950/60 border-navy-800 text-slate-300 hover:bg-navy-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    <span>🛤️</span>
                    <span>Clear Track</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">120 km/h line speed</p>
                </button>

                <button
                  onClick={() => { setScenarioIdx(0); setObstacleDistance(1850); }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    scenarioIdx === 0
                      ? 'bg-red-600 text-white border-red-400 shadow-glow-red font-bold'
                      : 'bg-navy-950/60 border-navy-800 text-slate-300 hover:bg-navy-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    <span>🐘</span>
                    <span>Elephant Breach</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Danger zone alert</p>
                </button>

                <button
                  onClick={() => { setScenarioIdx(1); setObstacleDistance(1400); }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    scenarioIdx === 1
                      ? 'bg-amber-600 text-slate-950 border-amber-400 shadow-glow-amber font-bold'
                      : 'bg-navy-950/60 border-navy-800 text-slate-300 hover:bg-navy-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    <span>🐄</span>
                    <span>Cattle Approach</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Embankment grazing</p>
                </button>

                <button
                  onClick={() => { setScenarioIdx(2); setObstacleDistance(950); }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    scenarioIdx === 2
                      ? 'bg-red-600 text-white border-red-400 shadow-glow-red font-bold'
                      : 'bg-navy-950/60 border-navy-800 text-slate-300 hover:bg-navy-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    <span>🐕</span>
                    <span>Stray on Rails</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Center ballast bed</p>
                </button>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
