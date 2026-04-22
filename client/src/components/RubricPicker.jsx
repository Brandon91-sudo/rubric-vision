import React from 'react';

export default function RubricPicker({ rubrics, selectedId, onSelect, temperature, onTemperature }) {
  const selected = rubrics.find(r => r.id === selectedId);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">
          Rubric
        </label>
        <select
          value={selectedId}
          onChange={e => onSelect(e.target.value)}
          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          {rubrics.length === 0 && <option value="">Loading…</option>}
          {rubrics.map(r => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        {selected && (
          <p className="mt-1.5 text-xs text-slate-500 leading-snug">{selected.description}</p>
        )}
      </div>

      <div>
        <label className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">
          <span>Temperature</span>
          <span className="font-mono text-indigo-600">{temperature.toFixed(1)}</span>
        </label>
        <input
          type="range"
          min="0"
          max="1"
          step="0.1"
          value={temperature}
          onChange={e => onTemperature(parseFloat(e.target.value))}
          className="w-full accent-indigo-500"
        />
        <div className="flex justify-between text-xs text-slate-400 mt-0.5">
          <span>Precise</span>
          <span>Creative</span>
        </div>
      </div>
    </div>
  );
}
