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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm overflow-y-auto animate-fade-in">
      <div className="bg-white dark:bg-navy-950 max-w-4xl w-full p-6 sm:p-8 space-y-6 border border-slate-200 dark:border-slate-800 rounded-xl shadow-modal relative my-auto max-h-[92vh] overflow-y-auto text-slate-800 dark:text-slate-200">
        
        {/* Top Institutional Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60 font-semibold uppercase">
                GOVERNMENT & RAILWAY MINISTRY BRIEFING
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                • EXECUTIVE ARCHITECTURE DOSSIER
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <span>RailVision AI:</span>
              <span className="text-blue-600 dark:text-blue-400">
                Autonomous Wildlife Collision Prevention Platform
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Trackside Optical Surveillance, Dynamic Locomotive Driver Advisory & Institutional Safety Analytics
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white border border-slate-200 dark:border-slate-700 transition"
          >
            ✕
          </button>
        </div>

        {/* 4 Executive KPI Pillars */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold">DERAILMENT RISK</span>
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white font-mono">-94.2%</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">High-speed corridor collision hazard mitigation</p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 mb-1">
              <Trees className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold">FAUNA MORTALITY</span>
            </div>
            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">0 TARGET</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Statutory compliance with National Green Tribunal (NGT)</p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 mb-1">
              <Gauge className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold">DETECTION HORIZON</span>
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white font-mono">2,400 M</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">vs. 300m human driver night visibility limit</p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 mb-1">
              <DollarSign className="w-4 h-4" />
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold">ANNUAL SAVINGS</span>
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white font-mono">$45M+</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Per zonal railway in avoided rolling stock destruction</p>
          </div>
        </div>

        {/* Section 1: The National Urgency (Problem Statement) */}
        <div className="space-y-2 p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs leading-relaxed">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Operational Imperative on National Rail Networks</span>
          </h4>
          <p className="text-slate-700 dark:text-slate-300">
            Across Indian Railways and international networks, heavy wildlife and livestock incursions represent a dual crisis: catastrophic ecological loss in protected forest reserves, paired with severe rolling stock damage, derailment hazard at line speeds of 110–130 km/h, and 8–24 hour mainline blockages.
          </p>
          <ul className="list-disc list-inside text-slate-600 dark:text-slate-400 space-y-1 pl-2 font-mono text-[11px]">
            <li>Locomotive cattle-guard, traction motor, and pneumatic brake-pipe destruction ($1.5M - $3M per event).</li>
            <li>Critical derailment risk for high-speed passenger services (Vande Bharat / Rajdhani / Mail Express).</li>
            <li>Direct compliance mandates under the National Green Tribunal (NGT) and Ministry of Environment & Forests.</li>
            <li>Alignment with Indian Railways Zero-Accident Mission & Kavach Automatic Train Protection (ATP).</li>
          </ul>
        </div>

        {/* Section 2: Technical Architecture for Governments */}
        <div className="space-y-3">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>End-to-End Operational Architecture</span>
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="font-bold text-blue-600 dark:text-blue-400 font-mono">1. Trackside Optical Node</span>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Low-power edge cameras mounted on catenary electrification masts (every 500m in wildlife zones) with dual optical & thermal night sensors.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="font-bold text-blue-600 dark:text-blue-400 font-mono">2. YOLOv8 Edge Inference</span>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Local AI model executes within 35ms. Polygon danger-zone algorithm checks if animal footprint intersects central track ballast envelope.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="font-bold text-blue-600 dark:text-blue-400 font-mono">3. Dual Alert Dispatch</span>
              <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                Direct RF radio signal to approaching locomotive cab (Kavach/ATP channel) + automated caution order on Station Master's console.
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Stopping Distance Physics Proof */}
        <div className="p-4 rounded-lg bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 space-y-2 text-xs">
          <h4 className="font-bold text-sm text-blue-900 dark:text-blue-200 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Locomotive Emergency Stopping Distance (ESD) Margin</span>
          </h4>
          <p className="text-slate-700 dark:text-slate-300">
            For a standard 24-coach passenger train or 58-wagon freight rake traveling at 130 km/h:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px] pt-1">
            <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 block">HUMAN EYE SIGHT</span>
              <span className="text-red-600 dark:text-red-400 font-bold text-sm">~250 - 350 m</span>
              <span className="text-slate-500 block text-[10px]">Unavoidable collision hazard</span>
            </div>
            <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 block">EMERGENCY STOP REQ.</span>
              <span className="text-amber-600 dark:text-amber-400 font-bold text-sm">820 - 950 m</span>
              <span className="text-slate-500 block text-[10px]">Pneumatic emergency brake</span>
            </div>
            <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 block">RAILVISION AI ADVANCE</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">2,000 - 2,500 m</span>
              <span className="text-emerald-600 dark:text-emerald-400 block text-[10px]">Full Safe Margin: +1,200m</span>
            </div>
          </div>
        </div>

        {/* Section 4: Regulatory & Institutional Readiness */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
              <Award className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>RDSO Specification Aligned</span>
            </span>
            <span>•</span>
            <span className="font-mono text-slate-600 dark:text-slate-400">CENELEC EN 50126/128/129 Ready</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={printBriefing}
              className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Print Executive Summary</span>
            </button>
            <button
              onClick={onClose}
              className="btn-primary text-xs py-1.5 px-4"
            >
              <span>Back to Operations Console</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
