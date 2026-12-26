import { useState } from 'react';
import { X, GitCompareArrows, ArrowRight } from 'lucide-react';
import { findShortestRelationPath } from '../lib/graph';

export default function RelationFinderModal({ persons, graphIndex, onClose, onJumpFocus }) {
  const [startId, setStartId] = useState(persons[0]?.id || '');
  const [targetId, setTargetId] = useState(persons[1]?.id || '');
  const [result, setResult] = useState(undefined);

  function handleFind() {
    if (!startId || !targetId) return;
    const path = findShortestRelationPath(startId, targetId, graphIndex);
    setResult(path);
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <GitCompareArrows className="h-4 w-4 text-emerald-600" />
            Cek Hubungan Keluarga (BFS)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600">Orang Pertama</label>
            <select
              value={startId}
              onChange={(e) => setStartId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600">Orang Kedua</label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={!startId || !targetId}
            onClick={handleFind}
            className="w-full rounded-lg bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Cari Jalur Terpendek
          </button>

          {result === null && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Belum ditemukan jalur relasi yang menghubungkan kedua orang ini. Hubungkan pasangan atau anak terlebih dahulu.
            </div>
          )}

          {Array.isArray(result) && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-xs font-semibold text-emerald-800">
                Jalur ditemukan ({Math.max(result.length - 1, 0)} langkah):
              </p>
              <div className="space-y-1.5">
                {result.map((node, idx) => (
                  <div key={`${node.person.id}-${idx}`} className="flex items-center gap-2 text-xs">
                    {idx > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
                        <ArrowRight className="h-3 w-3" /> {node.step}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onJumpFocus(node.person.id);
                        onClose();
                      }}
                      className="font-semibold text-emerald-900 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-700"
                    >
                      {node.person.full_name}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
