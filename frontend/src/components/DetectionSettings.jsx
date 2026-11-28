import { Sliders, Eye, EyeOff, Gauge, Zap, Layers, Sparkles } from 'lucide-react'

const COCO_ANIMALS = [
  'Elephant', 'Cow / Cattle', 'Canine (Dog)', 'Horse / Equine', 
  'Sheep / Ovine', 'Cat / Feline', 'Bird / Avian', 'Bear / Ursine', 
  'Zebra', 'Giraffe'
]

export default function DetectionSettings({ settings, onChange, disabled }) {
  const { confidence, showLabels, showConf, sampleRate } = settings

  const setPreset = (val) => {
    if (!disabled) onChange({ confidence: val })
  }

  return (
    <div className="enterprise-card p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Inference Telemetry
          </p>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Threshold & Model Calibration
          </p>
        </div>
        <span className="text-[11px] font-mono text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 px-2 py-0.5 rounded font-semibold">
          YOLOv8 Edge Engine
        </span>
      </div>

      {/* Confidence threshold & Presets */}
      <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex justify-between items-center">
          <label className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Fauna Detection Confidence Threshold</span>
          </label>
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            {(confidence * 100).toFixed(0)}% Floor
          </span>
        </div>

        {/* Quick Sensitivity Preset Buttons */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setPreset(0.25)}
            disabled={disabled}
            className={`py-1 px-2 rounded text-xs font-medium transition-colors ${
              Math.round(confidence * 100) === 25
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Sensitive (25%)
          </button>
          <button
            type="button"
            onClick={() => setPreset(0.40)}
            disabled={disabled}
            className={`py-1 px-2 rounded text-xs font-medium transition-colors ${
              Math.round(confidence * 100) === 40
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Balanced (40%)
          </button>
          <button
            type="button"
            onClick={() => setPreset(0.65)}
            disabled={disabled}
            className={`py-1 px-2 rounded text-xs font-medium transition-colors ${
              Math.round(confidence * 100) === 65
                ? 'bg-blue-600 text-white font-semibold'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Strict (65%)
          </button>
        </div>

        <input
          id="conf-slider"
          type="range"
          min="5" max="95" step="1"
          value={Math.round(confidence * 100)}
          onChange={(e) => onChange({ confidence: Number(e.target.value) / 100 })}
          disabled={disabled}
        />
        <div className="flex justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>5% (High Sensitivity)</span>
          <span>95% (False-Positive Rejection)</span>
        </div>
      </div>

      {/* Video Sample Rate */}
      <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex justify-between items-center">
          <label className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Video Keyframe Sampling Interval</span>
          </label>
          <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            1 in {sampleRate} frame{sampleRate > 1 ? 's' : ''}
          </span>
        </div>
        <input
          type="range"
          min="1" max="10" step="1"
          value={sampleRate}
          onChange={(e) => onChange({ sampleRate: Number(e.target.value) })}
          disabled={disabled}
        />
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {sampleRate === 1
            ? 'All frames analyzed: Optimal accuracy for high-speed train cameras (120+ km/h).'
            : `Sampling every ${sampleRate} frames: Approximately ${sampleRate}x higher processing speed for low-power edge nodes.`}
        </p>
      </div>

      {/* Overlay Toggles */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Visual Display Overlays
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            id="toggle-labels"
            onClick={() => onChange({ showLabels: !showLabels })}
            disabled={disabled}
            className={`p-2.5 rounded-lg border flex items-center justify-between text-xs font-medium transition-colors ${
              showLabels
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              <span>Bounding Boxes</span>
            </span>
            <span className={`w-2 h-2 rounded-full ${showLabels ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`} />
          </button>

          <button
            type="button"
            id="toggle-conf"
            onClick={() => onChange({ showConf: !showConf })}
            disabled={disabled}
            className={`p-2.5 rounded-lg border flex items-center justify-between text-xs font-medium transition-colors ${
              showConf
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Confidence Metric</span>
            </span>
            <span className={`w-2 h-2 rounded-full ${showConf ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`} />
          </button>
        </div>
      </div>

      {/* Monitored Wildlife Classes */}
      <div className="space-y-1.5 pt-1">
        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          Classified Fauna Inventory (10 Classes)
        </p>
        <div className="flex flex-wrap gap-1">
          {COCO_ANIMALS.map((name) => (
            <span
              key={name}
              className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
            >
              {name}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
