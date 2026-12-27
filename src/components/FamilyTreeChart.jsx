import { Heart, Home } from 'lucide-react';
import { getAvatarUrl } from '../lib/supabase';

function TreeAvatar({ person, size = 'md' }) {
  const url = getAvatarUrl(person?.photo_path);
  const cls = size === 'sm' ? 'h-10 w-10 text-xs' : 'h-12 w-12 text-sm';
  if (url) {
    return (
      <img
        src={url}
        alt={person.full_name}
        className={`${cls} shrink-0 rounded-full object-cover ring-2 ring-white shadow-sm`}
      />
    );
  }
  return (
    <div
      className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700 ring-2 ring-white shadow-sm`}
    >
      {person?.full_name?.slice(0, 1).toUpperCase() || '?'}
    </div>
  );
}

function NodeCard({ person, onSelect, tone = 'default', compact = false }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(person.id)}
      className={`flex ${compact ? 'w-24 p-2' : 'w-28 p-2.5'} flex-col items-center gap-1 rounded-xl border text-center shadow-sm transition hover:shadow-md ${
        tone === 'partner'
          ? 'border-rose-200 bg-rose-50/70 hover:border-rose-400'
          : 'border-slate-200 bg-white hover:border-emerald-400'
      }`}
    >
      <TreeAvatar person={person} size={compact ? 'sm' : 'md'} />
      <p className="w-full truncate text-[11px] font-semibold leading-tight text-slate-900">
        {person.full_name}
      </p>
      {!person.is_living && (
        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-medium text-slate-600">
          Alm.
        </span>
      )}
    </button>
  );
}

function CoupleBox({ person, partner, onSelect, compact = false, onViewBranch }) {
  return (
    <div
      className={`inline-flex items-start ${
        partner
          ? 'rounded-2xl border border-slate-300/80 bg-white/90 p-1.5 shadow-sm'
          : ''
      }`}
    >
      <NodeCard person={person} onSelect={onSelect} compact={compact} />
      {partner && (
        <>
          <div className="mt-7 flex items-center">
            <div className="h-0.5 w-2 bg-rose-300" />
            <Heart className="h-3 w-3 shrink-0 fill-rose-100 text-rose-500" />
            <div className="h-0.5 w-2 bg-rose-300" />
          </div>
          <div className="flex flex-col items-center gap-1">
            <NodeCard person={partner} onSelect={onSelect} tone="partner" compact={compact} />
            {onViewBranch && (
              <button
                type="button"
                onClick={() => onViewBranch(partner.id)}
                className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9px] font-medium text-rose-700 hover:bg-rose-100"
              >
                ↑ Pohon {partner.full_name.split(' ')[0]}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Cabang vertikal di dalam setiap kolom (Generasi 3, 4, dst.)
 * Menggunakan garis tulang punggung vertikal di sebelah kiri (L-branch).
 */
function VerticalDescendants({ parentId, graphIndex, onSelect, onViewBranch, visited }) {
  const children = graphIndex
    .getChildren(parentId)
    .map((c) => c.person)
    .filter((ch) => ch && !visited.has(ch.id));

  if (children.length === 0) return null;

  return (
    <div className="relative ml-4 mt-2 border-l-2 border-slate-400/70 pl-4 space-y-3">
      {children.map((child) => {
        const nextVisited = new Set(visited);
        nextVisited.add(child.id);
        const partners = graphIndex.getPartners(child.id);
        const primaryPartner = partners.find((p) => p.partner)?.partner || null;
        if (primaryPartner) nextVisited.add(primaryPartner.id);
        const partnerParents = primaryPartner
          ? graphIndex.getParents(primaryPartner.id).map((p) => p.person).filter(Boolean)
          : [];

        return (
          <div key={child.id} className="relative">
            {/* Garis mendatar L-branch dari tulang punggung kiri ke kotak */}
            <div className="absolute -left-4 top-8 h-0.5 w-4 bg-slate-400/70" />
            <div className="absolute -left-[20px] top-[29px] h-2 w-2 rounded-full bg-slate-500" />

            <CoupleBox
              person={child}
              partner={primaryPartner}
              onSelect={onSelect}
              compact
              onViewBranch={partnerParents.length > 0 ? () => onViewBranch?.(partnerParents[0].id) : null}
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

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-6 shadow-sm">
        <div className="mx-auto flex w-max min-w-full flex-col items-center">
          {/* LEVEL 1: MASTER / ROOT */}
          <CoupleBox
            person={rootPerson}
            partner={rootPartner}
            onSelect={onSelect}
            onViewBranch={
              rootPartnerParents.length > 0 ? () => onViewBranch?.(rootPartnerParents[0].id) : null
            }
          />

          {/* LEVEL 2: HORIZONTAL COLUMNS + LEVEL 3+: VERTICAL SPINES */}
          {level2Children.length > 0 && (
            <div className="flex flex-col items-center">
              <div className="h-6 w-0.5 bg-slate-400/70" />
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

                  return (
                    <div key={child.id} className="relative flex flex-col items-start px-4 pt-6">
                      {/* Garis horizontal penghubung antar kolom anak */}
                      {!isOnly && (
                        <div
                          className={`absolute top-0 h-0.5 bg-slate-400/70 ${
                            isFirst
                              ? 'left-16 right-0'
                              : isLast
                              ? 'left-0 right-[calc(100%-64px)]'
                              : 'left-0 right-0'
                          }`}
                        />
                      )}
                      {/* Garis turun ke kolom anak */}
                      <div className="absolute left-16 top-0 h-6 w-0.5 bg-slate-400/70" />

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

                      <VerticalDescendants
                        parentId={child.id}
                        graphIndex={graphIndex}
                        onSelect={onSelect}
                        onViewBranch={onViewBranch}
                        visited={colVisited}
                      />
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
