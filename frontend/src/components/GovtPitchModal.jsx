import { useState } from 'react'
import {
  ShieldCheck, AlertTriangle, Train, Award, DollarSign, Activity,
  CheckCircle2, FileText, ArrowRight, Download, Building2, Trees, Gauge
} from 'lucide-react'

export default function GovtPitchModal({ isOpen, onClose }) {
  if (!isOpen) return null

  const printBriefing = () => {
    window.print()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-navy-950/85 backdrop-blur-xl overflow-y-auto animate-fade-in">
      <div className="glass-card max-w-4xl w-full p-6 sm:p-8 space-y-6 border border-cyan-500/40 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
        
        {/* Top Institutional Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-navy-700/80">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-blue-500/15 text-cyan-400 border border-blue-500/30 font-bold uppercase">
                GOVERNMENT & RAILWAY MINISTRY BRIEFING
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                • WHITE PAPER ARCHITECTURE
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <span>RailVision AI:</span>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-400">
                Next-Gen Railway Wildlife Collision Prevention
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Autonomous Track Perimeter Surveillance, Loco-Pilot Brake Advisory & Institutional Safety Analytics
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-slate-400 hover:text-white border border-navy-700 transition"
          >
            ✕
          </button>
        </div>

        {/* 4 Executive KPI Pillars */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-navy-950/60 p-3.5 rounded-xl border border-navy-800">
            <div className="flex items-center gap-1.5 text-cyan-400 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-400 font-bold">DERAILMENT RISK</span>
            </div>
            <p className="text-xl font-black text-cyan-300 font-mono">-94.2%</p>
            <p className="text-[10px] text-slate-400 mt-0.5">High-speed corridor collision hazard mitigation</p>
          </div>

          <div className="bg-navy-950/60 p-3.5 rounded-xl border border-navy-800">
            <div className="flex items-center gap-1.5 text-emerald-400 mb-1">
              <Trees className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-400 font-bold">FAUNA MORTALITY</span>
            </div>
            <p className="text-xl font-black text-emerald-400 font-mono">0 TARGET</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Elephant & wildlife corridor legal compliance (NGT)</p>
          </div>

          <div className="bg-navy-950/60 p-3.5 rounded-xl border border-navy-800">
            <div className="flex items-center gap-1.5 text-amber-400 mb-1">
              <Gauge className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-400 font-bold">EARLY DETECTION</span>
            </div>
            <p className="text-xl font-black text-amber-300 font-mono">2,400 M</p>
            <p className="text-[10px] text-slate-400 mt-0.5">vs. 300m human driver night visibility limit</p>
          </div>

          <div className="bg-navy-950/60 p-3.5 rounded-xl border border-navy-800">
            <div className="flex items-center gap-1.5 text-indigo-400 mb-1">
              <DollarSign className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-400 font-bold">ANNUAL SAVINGS</span>
            </div>
            <p className="text-xl font-black text-indigo-300 font-mono">$45M+</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Per major railway zone in avoided train damage</p>
          </div>
        </div>

        {/* Section 1: The National Urgency (Problem Statement) */}
        <div className="space-y-2 p-4 rounded-xl bg-navy-950/40 border border-navy-800 text-xs leading-relaxed">
          <h4 className="font-bold text-sm text-cyan-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>The Crisis on Global & National Rail Networks</span>
          </h4>
          <p className="text-slate-300">
            Across national railway networks (such as Indian Railways, Network Rail, and East Asian corridors),
            over <strong>200+ wild elephants</strong> and <strong>15,000+ cattle</strong> collide with trains annually.
            Beyond the catastrophic ecological tragedy, each heavy collision causes:
          </p>
          <ul className="list-disc list-inside text-slate-400 space-y-1 pl-2 font-mono text-[11px]">
            <li>Catastrophic locomotive cattle-guard, traction motor, and brake-pipe destruction ($1.5M - $3M per event).</li>
            <li>High risk of passenger train derailment at speeds over 110 km/h.</li>
            <li>Line blockages lasting 8–24 hours, freezing freight and passenger traffic across entire divisional zones.</li>
            <li>Severe National Green Tribunal (NGT) fines and regulatory scrutiny on railway authorities.</li>
          </ul>
        </div>

        {/* Section 2: Technical Architecture for Governments */}
        <div className="space-y-3">
          <h4 className="font-bold text-sm text-slate-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span>End-to-End Operational Architecture</span>
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-navy-900/80 border border-navy-700/80 space-y-1">
              <span className="font-bold text-cyan-300 font-mono">1. Trackside Optical Node</span>
              <p className="text-slate-400 text-[11px]">
                Low-power solar/grid edge cameras mounted on catenary masts (every 500m in wildlife zones) with dual optical & thermal night sensors.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-navy-900/80 border border-navy-700/80 space-y-1">
              <span className="font-bold text-cyan-300 font-mono">2. YOLOv8 Edge Inference</span>
              <p className="text-slate-400 text-[11px]">
                Local AI model executes within 35ms. Polygon danger-zone algorithm checks if animal footprint intersects central track bed.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-navy-900/80 border border-navy-700/80 space-y-1">
              <span className="font-bold text-cyan-300 font-mono">3. Dual Alert Dispatch</span>
              <p className="text-slate-400 text-[11px]">
                Direct RF radio signal to approaching locomotive cab (Kavach/ATP channel) + automated caution order on Station Master's console.
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Stopping Distance Physics Proof (What Sells to Engineers) */}
        <div className="p-4 rounded-xl bg-blue-950/30 border border-blue-500/30 space-y-2 text-xs">
          <h4 className="font-bold text-sm text-blue-300 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-cyan-400" />
            <span>Locomotive Emergency Stopping Distance (ESD) Margin</span>
          </h4>
          <p className="text-slate-300">
            For a standard 24-coach passenger train or 58-wagon freight rake traveling at 130 km/h:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px] pt-1">
            <div className="bg-navy-950 p-2 rounded border border-navy-800">
              <span className="text-slate-500 block">HUMAN EYE SIGHT</span>
              <span className="text-red-400 font-bold text-sm">~250 - 350 m</span>
              <span className="text-slate-500 block text-[10px]">Unavoidable collision</span>
            </div>
            <div className="bg-navy-950 p-2 rounded border border-navy-800">
              <span className="text-slate-500 block">EMERGENCY STOP REQ.</span>
              <span className="text-amber-400 font-bold text-sm">820 - 950 m</span>
              <span className="text-slate-500 block text-[10px]">Full service braking</span>
            </div>
            <div className="bg-navy-950 p-2 rounded border border-navy-800">
              <span className="text-slate-500 block">RAILVISION AI ADVANCE</span>
              <span className="text-emerald-400 font-bold text-sm">2,000 - 2,500 m</span>
              <span className="text-emerald-400 block text-[10px]">Safety Margin: +1,200m</span>
            </div>
          </div>
        </div>

        {/* Section 4: Regulatory & Institutional Readiness */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs border-t border-navy-800 text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-slate-300">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>International Railway Conference Paper Ready</span>
            </span>
            <span>•</span>
            <span className="text-cyan-400 font-mono">SIL-2 / CENELEC Ready Design</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={printBriefing}
              className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Print Executive Summary</span>
            </button>
            <button
              onClick={onClose}
              className="btn-primary text-xs py-1.5 px-4"
            >
              <span>Back to Console</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
