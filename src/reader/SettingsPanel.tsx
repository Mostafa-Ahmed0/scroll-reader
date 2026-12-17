import { LIMITS, updateSettings, useSettings, type Theme } from '../core/settings';

const THEMES: { id: Theme; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'dark', label: 'Dark' },
  { id: 'black', label: 'Black' },
];

function Stepper({ label, value, display, min, max, step, onChange }: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const round = (v: number) => Math.round(v * 10) / 10;
  return (
    <div className="row">
      <span className="row-label">{label}</span>
      <button className="step" onClick={() => onChange(round(value - step))} disabled={value <= min} aria-label={`Less ${label.toLowerCase()}`}>
        −
      </button>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <button className="step" onClick={() => onChange(round(value + step))} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}>
        +
      </button>
      <span className="row-value">{display}</span>
    </div>
  );
}

export function SettingsPanel() {
  const s = useSettings();
  return (
    <div className="panel settings" role="dialog" aria-label="Text settings">
      <div className="row">
        <span className="row-label">Theme</span>
        <div className="choices">
          {THEMES.map((t) => (
            <button key={t.id} className={`swatch swatch-${t.id} ${s.theme === t.id ? 'on' : ''}`} onClick={() => updateSettings({ theme: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <span className="row-label">Font</span>
        <div className="choices">
          <button className={`choice serif ${s.font === 'serif' ? 'on' : ''}`} onClick={() => updateSettings({ font: 'serif' })}>
            Serif
          </button>
          <button className={`choice sans ${s.font === 'sans' ? 'on' : ''}`} onClick={() => updateSettings({ font: 'sans' })}>
            Sans
          </button>
        </div>
      </div>
      <Stepper label="Size" value={s.fontSize} display={`${s.fontSize}px`} {...LIMITS.fontSize} onChange={(v) => updateSettings({ fontSize: v })} />
      <Stepper label="Spacing" value={s.lineHeight} display={s.lineHeight.toFixed(1)} {...LIMITS.lineHeight} onChange={(v) => updateSettings({ lineHeight: v })} />
      <Stepper label="Width" value={s.width} display={`${s.width}`} {...LIMITS.width} onChange={(v) => updateSettings({ width: v })} />
      <label className="row check">
        <input type="checkbox" checked={s.justify} onChange={(e) => updateSettings({ justify: e.target.checked })} />
        Justify text
      </label>
    </div>
  );
}
