import React, { useRef, useState } from 'react';

const MAX_BYTES = 5 * 1024 * 1024;

export default function ImageInput({ image, onImage }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [coordInput, setCoordInput] = useState('');

  function processFile(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      alert('Only JPEG and PNG files are supported.');
      return;
    }
    if (file.size > MAX_BYTES) {
      alert('Image must be under 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const dataUrl = e.target.result;
      // Strip the data:image/...;base64, prefix to get raw base64
      const base64 = dataUrl.split(',')[1];
      onImage({ base64, previewUrl: dataUrl, name: file.name });
    };
    reader.readAsDataURL(file);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    processFile(file);
  }

  function openArcGIS() {
    const raw = coordInput.trim();
    if (!raw) {
      alert('Enter coordinates as: lat, lon');
      return;
    }
    const match = raw.match(/^(-?\d+\.?\d*)[,\s]+(-?\d+\.?\d*)$/);
    if (!match) {
      alert('Format: lat, lon  (e.g. 37.7749, -122.4194)');
      return;
    }
    const lat = parseFloat(match[1]);
    const lon = parseFloat(match[2]);
    // ArcGIS Map Viewer expects center=lon,lat
    const url = `https://www.arcgis.com/apps/mapviewer/index.html?center=${lon},${lat}&level=19`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Drop zone */}
      <div
        className={`relative border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors min-h-48
          ${dragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/50'}`}
        onClick={() => inputRef.current.click()}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {image ? (
          <img
            src={image.previewUrl}
            alt="Loaded aerial"
            className="max-h-64 max-w-full rounded-lg object-contain p-2"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 px-4 text-center">
            <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
            </svg>
            <p className="text-sm font-medium text-slate-600">Drop aerial image here</p>
            <p className="text-xs text-slate-400">PNG or JPEG · up to 5 MB</p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          onChange={e => processFile(e.target.files[0])}
        />
      </div>

      {image && (
        <p className="text-xs text-slate-500 truncate text-center">{image.name}</p>
      )}

      {/* ArcGIS Map Viewer helper */}
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
          Open in Map Viewer
        </p>
        <p className="text-xs text-slate-400 mb-2">
          Enter coordinates, navigate to the location, screenshot, then drag back above.
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="lat, lon  (e.g. 37.77, -122.42)"
            value={coordInput}
            onChange={e => setCoordInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && openArcGIS()}
            className="flex-1 text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
          <button
            onClick={openArcGIS}
            className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap"
          >
            Open ↗
          </button>
        </div>
      </div>
    </div>
  );
}
