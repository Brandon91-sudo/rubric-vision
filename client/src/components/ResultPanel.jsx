import React, { useState } from 'react';

export default function ResultPanel({
  result,
  streamedText,
  isClassifying,
  gradeResult,
  isGrading,
  onGrade,
  onFollowUp,
  hasImage,
}) {
  const [followUpInput, setFollowUpInput] = useState('');

  function submitFollowUp() {
    const msg = followUpInput.trim();
    if (!msg) return;
    onFollowUp(msg);
    setFollowUpInput('');
  }

  const confidencePct = result ? Math.round((result.confidence ?? 0) * 100) : 0;

  const confidenceColor =
    confidencePct >= 75 ? 'bg-emerald-500' :
    confidencePct >= 50 ? 'bg-amber-400' :
    'bg-rose-400';

  return (
    <div className="flex flex-col gap-4">
      {/* Streaming / idle state */}
      {!result && !isClassifying && (
        <div className="flex flex-col items-center justify-center min-h-40 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
          <p className="text-sm text-slate-400">
            {hasImage ? 'Select a rubric and click Classify.' : 'Upload an aerial image to get started.'}
          </p>
        </div>
      )}

      {isClassifying && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="inline-block w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
            <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Analyzing…</span>
          </div>
          <pre className="text-xs text-slate-700 whitespace-pre-wrap font-mono leading-relaxed max-h-64 overflow-y-auto">
            {streamedText}
            <span className="animate-pulse">▌</span>
          </pre>
        </div>
      )}

      {/* Structured result */}
      {result && !isClassifying && (
        <div className="flex flex-col gap-3">
          {/* Category + confidence */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-0.5">Category</p>
                <p className="text-xl font-bold text-slate-900 capitalize">{result.category}</p>
              </div>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full text-white ${confidenceColor}`}>
                {confidencePct}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${confidenceColor}`}
                  style={{ width: `${confidencePct}%` }}
                />
              </div>
              <span className="text-xs text-slate-400">Confidence</span>
            </div>
          </div>

          {/* Reasoning */}
          {result.reasoning && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Reasoning</p>
              <p className="text-sm text-slate-700 leading-relaxed">{result.reasoning}</p>
            </div>
          )}

          {/* Flags */}
          {result.flags && result.flags.length > 0 && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
              <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-2">Flags</p>
              <div className="flex flex-wrap gap-2">
                {result.flags.map((flag, i) => (
                  <span
                    key={i}
                    className="text-xs bg-amber-100 text-amber-800 border border-amber-200 rounded-full px-2.5 py-0.5"
                  >
                    {flag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Grade result */}
          {isGrading && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-slate-400 animate-pulse" />
                <span className="text-xs text-slate-500">Grading…</span>
              </div>
            </div>
          )}

          {gradeResult && !isGrading && (
            <div className="rounded-xl border border-violet-100 bg-violet-50 p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-violet-700 uppercase tracking-wide">Grade</p>
                <span className="text-2xl font-bold text-violet-700">{gradeResult.score}<span className="text-sm font-normal text-violet-400">/10</span></span>
              </div>
              <p className="text-sm text-violet-800 mb-3">{gradeResult.assessment}</p>
              {gradeResult.strengths?.length > 0 && (
                <div className="mb-2">
                  <p className="text-xs font-semibold text-emerald-700 mb-1">Strengths</p>
                  <ul className="text-xs text-slate-700 space-y-0.5">
                    {gradeResult.strengths.map((s, i) => <li key={i} className="flex gap-1"><span className="text-emerald-500">✓</span>{s}</li>)}
                  </ul>
                </div>
              )}
              {gradeResult.weaknesses?.length > 0 && (
                <div className="mb-2">
                  <p className="text-xs font-semibold text-rose-600 mb-1">Weaknesses</p>
                  <ul className="text-xs text-slate-700 space-y-0.5">
                    {gradeResult.weaknesses.map((w, i) => <li key={i} className="flex gap-1"><span className="text-rose-400">✗</span>{w}</li>)}
                  </ul>
                </div>
              )}
              {gradeResult.suggested_category && gradeResult.suggested_category !== result.category && (
                <p className="text-xs text-violet-600 mt-2">
                  Suggested category: <span className="font-semibold capitalize">{gradeResult.suggested_category}</span>
                </p>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            <button
              onClick={onGrade}
              disabled={isGrading}
              className="text-xs bg-violet-100 hover:bg-violet-200 text-violet-700 font-semibold px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
            >
              Grade this result
            </button>
          </div>

          {/* Follow-up */}
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Ask a follow-up</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={followUpInput}
                onChange={e => setFollowUpInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submitFollowUp()}
                placeholder="What features suggest this classification?"
                className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                onClick={submitFollowUp}
                disabled={!followUpInput.trim()}
                className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-40"
              >
                Ask
              </button>
            </div>
          </div>

          {/* Follow-up response streamed inline */}
          {streamedText && !isClassifying && (
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Response</p>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{streamedText}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
