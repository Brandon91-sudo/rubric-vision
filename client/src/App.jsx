import React, { useState, useEffect, useCallback } from 'react';
import ImageInput from './components/ImageInput.jsx';
import RubricPicker from './components/RubricPicker.jsx';
import ResultPanel from './components/ResultPanel.jsx';
import HistoryPanel from './components/HistoryPanel.jsx';

function parseResultJson(text) {
  // Walk backwards through `}` occurrences to find the outermost complete JSON object
  let idx = text.lastIndexOf('}');
  while (idx >= 0) {
    const start = text.lastIndexOf('{', idx);
    if (start === -1) break;
    try {
      const candidate = JSON.parse(text.slice(start, idx + 1));
      if (candidate.category !== undefined) return candidate;
    } catch {
      /* keep searching */
    }
    idx = text.lastIndexOf('}', idx - 1);
  }
  return null;
}

async function consumeSSE(response, onToken) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop(); // keep incomplete trailing line

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const payload = line.slice(6).trim();
      if (payload === '[DONE]') return fullText;
      try {
        const { text, error } = JSON.parse(payload);
        if (error) throw new Error(error);
        if (text) {
          fullText += text;
          onToken(fullText);
        }
      } catch {
        /* ignore malformed chunk */
      }
    }
  }
  return fullText;
}

export default function App() {
  const [rubrics, setRubrics] = useState([]);
  const [selectedRubricId, setSelectedRubricId] = useState('');
  const [temperature, setTemperature] = useState(0.2);
  const [image, setImage] = useState(null);

  const [isClassifying, setIsClassifying] = useState(false);
  const [streamedText, setStreamedText] = useState('');
  const [result, setResult] = useState(null);
  const [conversationHistory, setConversationHistory] = useState([]);

  const [isGrading, setIsGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState(null);

  const [history, setHistory] = useState([]);

  useEffect(() => {
    fetch('/api/rubrics')
      .then(r => r.json())
      .then(data => {
        setRubrics(data);
        if (data.length > 0) setSelectedRubricId(data[0].id);
      })
      .catch(console.error);
  }, []);

  const classify = useCallback(async () => {
    if (!image || !selectedRubricId) return;
    setIsClassifying(true);
    setStreamedText('');
    setResult(null);
    setGradeResult(null);

    try {
      const response = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: image.base64,
          rubricId: selectedRubricId,
          temperature,
          conversationHistory,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Server error');
      }

      const fullText = await consumeSSE(response, setStreamedText);
      const parsed = parseResultJson(fullText);

      if (parsed) {
        setResult(parsed);
        const rubric = rubrics.find(r => r.id === selectedRubricId);
        const historyEntry = {
          id: Date.now(),
          rubricId: selectedRubricId,
          rubricName: rubric?.name ?? selectedRubricId,
          result: parsed,
          imagePreview: image.previewUrl,
          imageBase64: image.base64,
          timestamp: new Date().toLocaleTimeString(),
        };
        setHistory(prev => [historyEntry, ...prev]);
        setConversationHistory([
          {
            role: 'user',
            content: `[Aerial image classified with "${rubric?.name}" rubric]`,
          },
          { role: 'assistant', content: fullText },
        ]);
        // Clear streaming text once result is parsed
        setStreamedText('');
      }
    } catch (err) {
      alert(`Classification failed: ${err.message}`);
    } finally {
      setIsClassifying(false);
    }
  }, [image, selectedRubricId, temperature, conversationHistory, rubrics]);

  const followUp = useCallback(async userMessage => {
    if (!image) return;
    setStreamedText('');

    try {
      const response = await fetch('/api/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationHistory,
          userMessage,
          imageBase64: image.base64,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Server error');
      }

      const fullText = await consumeSSE(response, setStreamedText);
      setConversationHistory(prev => [
        ...prev,
        { role: 'user', content: userMessage },
        { role: 'assistant', content: fullText },
      ]);
    } catch (err) {
      alert(`Follow-up failed: ${err.message}`);
    }
  }, [image, conversationHistory]);

  const grade = useCallback(async () => {
    if (!result || !image) return;
    setIsGrading(true);
    setGradeResult(null);

    try {
      const response = await fetch('/api/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classification: result,
          rubricId: selectedRubricId,
          imageBase64: image.base64,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Server error');
      }

      const data = await response.json();
      setGradeResult(data);
    } catch (err) {
      alert(`Grading failed: ${err.message}`);
    } finally {
      setIsGrading(false);
    }
  }, [result, image, selectedRubricId]);

  function loadFromHistory(item) {
    setSelectedRubricId(item.rubricId);
    setResult(item.result);
    setGradeResult(null);
    setStreamedText('');
    setConversationHistory([]);
    // Restore the image if available
    if (item.imageBase64) {
      setImage({
        base64: item.imageBase64,
        previewUrl: item.imagePreview,
        name: 'history',
      });
    }
  }

  function handleNewImage(img) {
    setImage(img);
    setResult(null);
    setGradeResult(null);
    setStreamedText('');
    setConversationHistory([]);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
          <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
        </div>
        <div>
          <h1 className="text-base font-bold text-slate-900 leading-none">Rubric Vision</h1>
          <p className="text-xs text-slate-400 mt-0.5">Claude-powered aerial image classifier</p>
        </div>
      </header>

      {/* Main layout */}
      <main className="flex-1 grid grid-cols-[320px_1fr_280px] gap-4 p-4 max-h-[calc(100vh-65px)] overflow-hidden">
        {/* Left — image input */}
        <aside className="flex flex-col gap-4 overflow-y-auto">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Image</h2>
            <ImageInput image={image} onImage={handleNewImage} />
          </section>
        </aside>

        {/* Center — controls + results */}
        <section className="flex flex-col gap-4 overflow-y-auto">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <RubricPicker
              rubrics={rubrics}
              selectedId={selectedRubricId}
              onSelect={id => { setSelectedRubricId(id); setResult(null); setGradeResult(null); setStreamedText(''); }}
              temperature={temperature}
              onTemperature={setTemperature}
            />
            <button
              onClick={classify}
              disabled={!image || !selectedRubricId || isClassifying}
              className="mt-4 w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
            >
              {isClassifying ? 'Classifying…' : 'Classify Image'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex-1">
            <ResultPanel
              result={result}
              streamedText={streamedText}
              isClassifying={isClassifying}
              gradeResult={gradeResult}
              isGrading={isGrading}
              onGrade={grade}
              onFollowUp={followUp}
              hasImage={!!image}
            />
          </div>
        </section>

        {/* Right — history */}
        <aside className="flex flex-col gap-2 overflow-y-auto">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex-1">
            <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">History</h2>
            <HistoryPanel history={history} onSelect={loadFromHistory} />
          </div>
        </aside>
      </main>
    </div>
  );
}
