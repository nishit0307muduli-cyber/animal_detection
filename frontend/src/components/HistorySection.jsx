import { useState } from 'react'
import {
  History, Trash2, Image as ImageIcon, Film, Camera, Clock,
  Download, Filter, Search, ShieldCheck, AlertTriangle, FileJson
} from 'lucide-react'

const ALERT_STYLES = {
  danger:  { dot: 'bg-red-600',    label: 'Critical Hazard', text: 'text-red-700 dark:text-red-400',     border: 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40' },
  warning: { dot: 'bg-amber-600',  label: 'Perimeter Caution', text: 'text-amber-700 dark:text-amber-400', border: 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40' },
  none:    { dot: 'bg-emerald-600',label: 'Track Clear',      text: 'text-emerald-700 dark:text-emerald-400', border: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40' },
  error:   { dot: 'bg-slate-500',  label: 'Anomaly',          text: 'text-slate-600 dark:text-slate-400', border: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800' },
}

function HistoryItem({ entry, isFullView }) {
  const cfg = ALERT_STYLES[entry.alertLevel] ?? ALERT_STYLES.none
  const dateObj = new Date(entry.timestamp)
  const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const dateStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <div className={`flex items-center justify-between gap-3 bg-white dark:bg-slate-900/80 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors ${
      isFullView ? 'p-3.5' : 'p-3'
    }`}>
      <div className="flex items-center gap-3 min-w-0">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border ${
          entry.type === 'image'
            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-900/60 text-blue-600 dark:text-blue-400'
            : entry.type === 'live'
            ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400'
            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
        }`}>
          {entry.type === 'image' ? <ImageIcon className="w-4 h-4" /> : entry.type === 'live' ? <Camera className="w-4 h-4" /> : <Film className="w-4 h-4" />}
        </div>

        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
            {entry.filename}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{dateStr} {timeStr}</span>
            </span>
            <span>•</span>
            <span className="uppercase font-semibold">{entry.type}</span>
            <span>•</span>
            <span>
              {entry.count} fauna detection{entry.count !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold flex items-center gap-1.5 ${cfg.border} ${cfg.text}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
          <span>{cfg.label}</span>
        </span>
      </div>
    </div>
  )
}

export default function HistorySection({ history = [], onClear, isFullView = false }) {
  const [filter, setFilter] = useState('all') // 'all' | 'danger' | 'warning' | 'none'
  const [searchQuery, setSearchQuery] = useState('')

  const filteredHistory = history.filter((item) => {
    const matchesFilter = filter === 'all' || item.alertLevel === filter
    const matchesSearch = !searchQuery.trim() ||
      item.filename.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.type.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesFilter && matchesSearch
  })

  const exportHistoryCsv = () => {
    if (history.length === 0) return
    const headers = ['Record_ID', 'Asset_Filename', 'Channel_Type', 'Hazard_Classification', 'Detections_Count', 'Timestamp_ISO']
    const rows = history.map(h => [
      h.id,
      `"${h.filename}"`,
      h.type,
      h.alertLevel,
      h.count,
      h.timestamp
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `railvision_inspection_register_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const exportHistoryJson = () => {
    if (history.length === 0) return
    const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `railvision_inspection_register_${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={`enterprise-card space-y-4 ${
      isFullView ? 'p-6 sm:p-8 min-h-[500px]' : 'p-5'
    }`}>
      {/* Header & Title */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Statutory Record
          </p>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Track Inspection Audit Register
            </h3>
            <span className="font-mono text-xs px-2 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {history.length} record{history.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {history.length > 0 && (
            <>
              <button
                onClick={exportHistoryCsv}
                className="btn-secondary text-xs py-1.5 px-3 font-mono flex items-center gap-1.5"
                title="Export Official CSV Register"
              >
                <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Export CSV</span>
              </button>

              <button
                onClick={exportHistoryJson}
                className="btn-secondary text-xs py-1.5 px-3 font-mono flex items-center gap-1.5"
                title="Export Official JSON Register"
              >
                <FileJson className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Export JSON</span>
              </button>

              <button
                id="clear-history-btn"
                className="btn-secondary text-xs py-1.5 px-2.5 text-slate-500 hover:text-red-600 dark:hover:text-red-400 font-mono"
                onClick={onClear}
                title="Clear Historical Register"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      {history.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Filter by asset name, channel, or sector ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-mono"
            />
          </div>

          {/* Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
            <span className="text-slate-500 text-[11px] mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Filter:
            </span>
            <button
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                filter === 'all'
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All ({history.length})
            </button>
            <button
              onClick={() => setFilter('danger')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                filter === 'danger'
                  ? 'bg-red-600 text-white font-semibold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Hazards ({history.filter(h => h.alertLevel === 'danger').length})
            </button>
            <button
              onClick={() => setFilter('warning')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                filter === 'warning'
                  ? 'bg-amber-600 text-white font-semibold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Cautions ({history.filter(h => h.alertLevel === 'warning').length})
            </button>
            <button
              onClick={() => setFilter('none')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                filter === 'none'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Clear ({history.filter(h => h.alertLevel === 'none').length})
            </button>
          </div>
        </div>
      )}

      {/* History Items List */}
      {filteredHistory.length === 0 ? (
        <div className="text-center py-10 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-slate-500">
          <History className="w-8 h-8 mx-auto mb-1.5 opacity-40 text-slate-400" />
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {history.length === 0 ? 'No Statutory Inspection Records Yet' : 'No records match current filter'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm mx-auto">
            All AI optical scans, video inspections, and live camera alerts persist locally in this browser register.
          </p>
        </div>
      ) : (
        <div className={`space-y-1.5 pr-1 ${isFullView ? 'max-h-[600px] overflow-y-auto' : 'max-h-80 overflow-y-auto'}`}>
          {filteredHistory.map((entry) => (
            <HistoryItem key={entry.id} entry={entry} isFullView={isFullView} />
          ))}
        </div>
      )}
    </div>
  )
}
