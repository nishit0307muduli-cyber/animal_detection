import { AlertTriangle, AlertCircle, CheckCircle2, XCircle, ArrowRight } from 'lucide-react'

const CONFIGS = {
  danger: {
    bg:       'bg-red-50 dark:bg-red-950/40',
    border:   'border-red-200 dark:border-red-800/80',
    icon:     <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />,
    badgeBg:  'bg-red-600 text-white font-semibold',
    statusTag:'CRITICAL PERIMETER BREACH',
    title:    'CRITICAL OBSTRUCTION: FAUNA DETECTED IN TRACK PATH',
    titleCls: 'text-red-800 dark:text-red-300',
    action:   'EMERGENCY ADVISORY: Audible Deterrent Signal Active • Service Braking Protocol Initiated',
  },
  warning: {
    bg:       'bg-amber-50 dark:bg-amber-950/40',
    border:   'border-amber-200 dark:border-amber-800/80',
    icon:     <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
    badgeBg:  'bg-amber-600 text-white font-semibold',
    statusTag:'PERIMETER CAUTION',
    title:    'CAUTION: ANIMAL OBSERVED IN TRACK EMBANKMENT VICINITY',
    titleCls: 'text-amber-800 dark:text-amber-300',
    action:   'SPEED RESTRICTION ADVISORY: Enhanced Forward Vigilance • Maintain Visual Contact',
  },
  none: {
    bg:       'bg-emerald-50 dark:bg-emerald-950/40',
    border:   'border-emerald-200 dark:border-emerald-800/80',
    icon:     <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
    badgeBg:  'bg-emerald-700 text-white font-semibold',
    statusTag:'CORRIDOR CLEAR',
    title:    'NO TRACK OBSTRUCTIONS DETECTED: LINE CLEAR',
    titleCls: 'text-emerald-800 dark:text-emerald-300',
    action:   'NORMAL OPERATION: Authorized Standard Line Speed Across Monitored Block',
  },
  error: {
    bg:       'bg-red-50 dark:bg-red-950/40',
    border:   'border-red-200 dark:border-red-800/80',
    icon:     <XCircle className="w-5 h-5 text-red-600 dark:text-red-400" />,
    badgeBg:  'bg-red-600 text-white font-semibold',
    statusTag:'SYSTEM FAULT',
    title:    'INFERENCE TELEMETRY ANOMALY',
    titleCls: 'text-red-800 dark:text-red-300',
    action:   'FAILSAFE ACTIVE: Check camera stream connection or restart inference node',
  },
}

export default function AlertSection({ alertLevel, alertMessage, error, onDismiss }) {
  const level = error ? 'error' : alertLevel

  if (!level || level === 'idle') return null

  const cfg = CONFIGS[level] ?? CONFIGS.none
  const message = error || alertMessage

  return (
    <div
      id={`alert-${level}`}
      className={`p-4 rounded-lg border ${cfg.bg} ${cfg.border} relative transition-all duration-200`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${cfg.badgeBg}`}>
            {cfg.statusTag}
          </span>
          <span className="text-slate-500 dark:text-slate-400 text-xs font-mono">• PROTOCOL RAIL-7A</span>
        </div>
        {onDismiss && (
          <button onClick={onDismiss} className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white px-2 py-0.5">
            Dismiss ✕
          </button>
        )}
      </div>

      <div className="flex items-start gap-3">
        <div className="p-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex-shrink-0 mt-0.5">
          {cfg.icon}
        </div>

        <div className="flex-1 min-w-0">
          <h4 className={`text-sm font-bold ${cfg.titleCls}`}>
            {cfg.title}
          </h4>
          {message && (
            <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
              {message}
            </p>
          )}
          <p className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-1 flex items-center gap-1.5 font-semibold">
            <ArrowRight className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
            <span>{cfg.action}</span>
          </p>
        </div>
      </div>
    </div>
  )
}
