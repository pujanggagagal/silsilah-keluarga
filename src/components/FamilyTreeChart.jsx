import { useState } from 'react';
import { Home, ChevronDown, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { getAvatarUrl } from '../lib/supabase';

function TreeAvatar({ person, size = 'md' }) {
  const url = getAvatarUrl(person?.photo_path);
  const cls = size === 'sm' ? 'h-10 w-10 text-xs' : 'h-12 w-12 text-sm';
  const almFilter = !person?.is_living ? 'grayscale-[45%] opacity-90' : '';
  if (url) {
    return (
      <img
        src={url}
        alt={person.full_name}
        className={`${cls} ${almFilter} shrink-0 rounded-full object-cover ring-1 ring-slate-200`}
      />
    );
  }
  return (
    <div
      className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-700 ring-1 ring-slate-200`}
    >
      {person?.full_name?.slice(0, 1).toUpperCase() || '?'}
    </div>
  );
}

function NodeCard({ person, onSelect, compact = false }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(person.id)}
      className={`flex ${compact ? 'w-[92px]' : 'w-[106px]'} flex-col items-center overflow-hidden rounded-xl border border-slate-300 bg-white text-center transition hover:border-emerald-500 hover:shadow-sm`}
    >
      <div className="flex w-full justify-center bg-slate-50/70 px-2 pb-1.5 pt-2.5">
        <TreeAvatar person={person} size={compact ? 'sm' : 'md'} />
      </div>
      <div className="w-full border-t border-slate-200 bg-white px-1.5 py-1">
        <p className="w-full truncate text-[10.5px] font-semibold leading-tight text-slate-900">
          {person.full_name}
        </p>
        {!person.is_living && (
          <p className="text-[9px] font-medium text-slate-500">(Alm.)</p>
        )}
      </div>
    </button>
  );
}

function Dot({ className = '' }) {
  return <span className={`pointer-events-none h-2 w-2 rounded-full bg-slate-700 ${className}`} />;
}

function CoupleBox({ person, partner, onSelect, compact = false, onViewBranch }) {
  return (
    <div className="flex flex-col items-center">
      <div
        className={`inline-flex items-start gap-1.5 ${
          partner ? 'rounded-2xl border border-slate-400 bg-white p-1.5 shadow-sm' : ''
        }`}
      >
        <NodeCard person={person} onSelect={onSelect} compact={compact} />
        {partner && <NodeCard person={partner} onSelect={onSelect} compact={compact} />}
      </div>
      {partner && onViewBranch && (
        <button
          type="button"
          onClick={() => onViewBranch(partner.id)}
          className="mt-1 max-w-[200px] truncate rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[9.5px] font-medium text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
        >
          ↑ Silsilah {partner.full_name}
        </button>
      )}
    </div>
  );
}

/**
 * Cabang vertikal di dalam setiap kolom (Generasi 3, 4, dst.)
 * Garis tulang punggung solid di sebelah kiri dengan titik simpul (•) di setiap cabang.
 */
function VerticalDescendants({ parentId, graphIndex, onSelect, onViewBranch, visited }) {
  const children = graphIndex
    .getChildren(parentId)
    .map((c) => c.person)
    .filter((ch) => ch && !visited.has(ch.id));

  if (children.length === 0) return null;

  return (
    <div className="relative ml-3 pt-4">
      {children.map((child, idx) => {
        const isLast = idx === children.length - 1;
        const nextVisited = new Set(visited);
        nextVisited.add(child.id);
        const partners = graphIndex.getPartners(child.id);
        const primaryPartner = partners.find((p) => p.partner)?.partner || null;
        if (primaryPartner) nextVisited.add(primaryPartner.id);
        const partnerParents = primaryPartner
          ? graphIndex.getParents(primaryPartner.id).map((p) => p.person).filter(Boolean)
          : [];

        return (
          <div key={child.id} className="relative pb-4 pl-5 last:pb-0">
            {/* Garis tulang punggung vertikal kiri */}
            <div
              className={`absolute left-0 w-0.5 bg-slate-700 ${
                idx === 0 ? '-top-4' : 'top-0'
              } ${isLast ? 'h-9' : 'bottom-0'}`}
            />
            {/* Garis mendatar ke kotak anak + titik simpul (•) */}
            <div className="absolute left-0 top-9 h-0.5 w-5 bg-slate-700" />
            <Dot className="absolute left-[16px] top-[32.5px]" />

            <CoupleBox
              person={child}
              partner={primaryPartner}
              onSelect={onSelect}
              compact
              onViewBranch={
                partnerParents.length > 0 ? () => onViewBranch?.(partnerParents[0].id) : null
              }
            />

            <VerticalDescendants
              parentId={child.id}
              graphIndex={graphIndex}
              onSelect={onSelect}
              onViewBranch={onViewBranch}
              visited={nextVisited}
            />
          </div>
        );
      })}
    </div>
  );
}

export default function FamilyTreeChart({
  rootId,
  mainRootId,
  persons,
  graphIndex,
  onSelect,
  onViewBranch,
  onResetRoot,
}) {
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());
  const [zoom, setZoom] = useState(1);

  function toggleCollapse(id) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const effectiveRootId =
    rootId && graphIndex.personMap.has(rootId)
      ? rootId
      : persons.find((p) => graphIndex.getParents(p.id).length === 0)?.id || persons[0]?.id;

  if (!effectiveRootId) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
        Belum ada anggota keluarga.
      </div>
    );
  }

  const rootPerson = graphIndex.personMap.get(effectiveRootId);
  const visited = new Set([effectiveRootId]);
  const rootPartners = graphIndex.getPartners(effectiveRootId);
  const rootPartner = rootPartners.find((p) => p.partner)?.partner || null;
  if (rootPartner) visited.add(rootPartner.id);
  const rootPartnerParents = rootPartner
    ? graphIndex.getParents(rootPartner.id).map((p) => p.person).filter(Boolean)
    : [];

  const level2Children = graphIndex
    .getChildren(effectiveRootId)
    .map((c) => c.person)
    .filter((ch) => ch && !visited.has(ch.id));

  const isViewingSubRoot = mainRootId && effectiveRootId !== mainRootId;

  return (
    <div className="space-y-2">
      {isViewingSubRoot && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <span>
            Master saat ini: <strong>{rootPerson?.full_name}</strong>
          </span>
          <button
            type="button"
            onClick={onResetRoot}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700"
          >
            <Home className="h-3.5 w-3.5" /> Kembali ke Pohon Utama
          </button>
        </div>
      )}

      {/* Header Judul Dinamis + Zoom Controls (lightweight glass) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/80 px-3.5 py-2 shadow-sm backdrop-blur-sm">
        <p className="text-xs font-bold text-slate-800">
          Silsilah Keluarga Besar{' '}
          <span className="text-emerald-700">{rootPerson?.full_name}</span>
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(1))))}
            title="Perkecil"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Reset zoom"
            className="min-w-[44px] rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(1))))}
            title="Perbesar"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div
          className="mx-auto flex w-max min-w-full flex-col items-center origin-top transition-transform duration-150"
          style={{ transform: `scale(${zoom})` }}
        >
          {/* LEVEL 1: MASTER / ROOT */}
          <div className="relative flex flex-col items-center">
            <CoupleBox
              person={rootPerson}
              partner={rootPartner}
              onSelect={onSelect}
              onViewBranch={
                rootPartnerParents.length > 0 ? () => onViewBranch?.(rootPartnerParents[0].id) : null
              }
            />
            {level2Children.length > 0 && (
              <Dot className="-mt-1" />
            )}
          </div>

          {/* LEVEL 2: HORIZONTAL COLUMNS + LEVEL 3+: VERTICAL SPINES */}
          {level2Children.length > 0 && (
            <div className="flex flex-col items-center">
              <div className="h-5 w-0.5 bg-slate-700" />
              <div className="flex items-start justify-center">
                {level2Children.map((child, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === level2Children.length - 1;
                  const isOnly = level2Children.length === 1;
                  const colVisited = new Set(visited);
                  colVisited.add(child.id);
                  const partners = graphIndex.getPartners(child.id);
                  const primaryPartner = partners.find((p) => p.partner)?.partner || null;
                  if (primaryPartner) colVisited.add(primaryPartner.id);
                  const partnerParents = primaryPartner
                    ? graphIndex.getParents(primaryPartner.id).map((p) => p.person).filter(Boolean)
                    : [];

                  const hasDescendants = graphIndex
                    .getChildren(child.id)
                    .some((c) => c.person && !colVisited.has(c.person.id));
                  const isCollapsed = collapsedIds.has(child.id);

                  return (
                    <div key={child.id} className="relative flex flex-col items-start px-5 pt-6">
                      {/* Garis horizontal antar kolom anak */}
                      {!isOnly && (
                        <div
                          className={`absolute top-0 h-0.5 bg-slate-700 ${
                            isFirst
                              ? 'left-1/2 right-0'
                              : isLast
                              ? 'left-0 right-1/2'
                              : 'left-0 right-0'
                          }`}
                        />
                      )}
                      {/* Garis turun ke tengah atas kotak anak + titik simpul (•) */}
                      <div className="absolute left-1/2 top-0 h-6 w-0.5 -translate-x-1/2 bg-slate-700" />
                      <Dot className="absolute left-1/2 top-[20px] -translate-x-1/2" />

                      <CoupleBox
                        person={child}
                        partner={primaryPartner}
                        onSelect={onSelect}
                        onViewBranch={
                          partnerParents.length > 0
                            ? () => onViewBranch?.(partnerParents[0].id)
                            : null
                        }
                      />

                      {hasDescendants && (
                        <button
                          type="button"
                          onClick={() => toggleCollapse(child.id)}
                          className="ml-3 mt-1.5 inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                        >
                          {isCollapsed ? (
                            <>
                              <ChevronRight className="h-3 w-3" /> Buka Cabang
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3 w-3" /> Tutup Cabang
                            </>
                          )}
                        </button>
                      )}

                      {!isCollapsed && (
                        <VerticalDescendants
                          parentId={child.id}
                          graphIndex={graphIndex}
                          onSelect={onSelect}
                          onViewBranch={onViewBranch}
                          visited={colVisited}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
