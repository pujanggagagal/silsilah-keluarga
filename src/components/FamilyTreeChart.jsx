import { Heart } from 'lucide-react';
import { getAvatarUrl } from '../lib/supabase';

function TreeAvatar({ person }) {
  const url = getAvatarUrl(person?.photo_path);
  if (url) {
    return (
      <img
        src={url}
        alt={person.full_name}
        className="h-12 w-12 rounded-full object-cover ring-2 ring-white shadow-sm"
      />
    );
  }
  return (
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700 ring-2 ring-white shadow-sm">
      {person?.full_name?.slice(0, 1).toUpperCase() || '?'}
    </div>
  );
}

function NodeCard({ person, onSelect, tone = 'default' }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(person.id)}
      className={`flex w-28 flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center shadow-sm transition hover:shadow-md ${
        tone === 'partner'
          ? 'border-rose-200 bg-rose-50/70 hover:border-rose-400'
          : 'border-slate-200 bg-white hover:border-emerald-400'
      }`}
    >
      <TreeAvatar person={person} />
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

function TreeBranch({ personId, graphIndex, onSelect, visited = new Set() }) {
  if (!personId || visited.has(personId)) return null;
  const person = graphIndex.personMap.get(personId);
  if (!person) return null;

  const nextVisited = new Set(visited);
  nextVisited.add(personId);

  const partners = graphIndex.getPartners(personId);
  const primaryPartner = partners.find((p) => p.partner)?.partner || null;
  if (primaryPartner) nextVisited.add(primaryPartner.id);

  // Orang tua dari sisi pasangan (mis. orang tua dari Ibu), jika belum tampil di atas
  const partnerParents = primaryPartner
    ? graphIndex
        .getParents(primaryPartner.id)
        .map((p) => p.person)
        .filter((par) => par && !nextVisited.has(par.id))
    : [];

  const children = graphIndex
    .getChildren(personId)
    .map((c) => c.person)
    .filter((ch) => ch && !nextVisited.has(ch.id));

  return (
    <div className="flex flex-col items-center">
      {/* Couple row — kotak luar per keluarga inti */}
      <div
        className={`flex items-center ${
          primaryPartner
            ? 'rounded-2xl border border-slate-200/90 bg-white/80 p-1.5 shadow-sm'
            : ''
        }`}
      >
        <NodeCard person={person} onSelect={onSelect} />
        {primaryPartner && (
          <>
            <div className="flex items-center">
              <div className="h-0.5 w-3 bg-rose-300" />
              <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-100 text-rose-500" />
              <div className="h-0.5 w-3 bg-rose-300" />
            </div>
            <div className="relative flex flex-col items-center">
              {partnerParents.length > 0 && (
                <div className="pointer-events-none absolute bottom-full left-1/2 flex flex-col items-start pl-24">
                  <div className="flex items-end justify-center">
                    {partnerParents.map((par, idx) => {
                      const isFirst = idx === 0;
                      const isLast = idx === partnerParents.length - 1;
                      const isOnly = partnerParents.length === 1;
                      return (
                        <div key={par.id} className="pointer-events-auto relative flex flex-col items-center px-2 pb-4">
                          <NodeCard person={par} onSelect={onSelect} />
                          <div className="absolute bottom-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-rose-300" />
                          {!isOnly && (
                            <div
                              className={`absolute bottom-0 h-0.5 bg-rose-300 ${
                                isFirst
                                  ? 'left-1/2 right-0'
                                  : isLast
                                  ? 'left-0 right-1/2'
                                  : 'left-0 right-0'
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {/* Garis sambung lurus ke tengah foto pasangan */}
                  <div className="h-4 w-0.5 -ml-6 self-start bg-rose-300" />
                  <div className="absolute bottom-4 left-0 h-0.5 w-20 bg-rose-300" />
                </div>
              )}
              <NodeCard person={primaryPartner} onSelect={onSelect} tone="partner" />
            </div>
          </>
        )}
      </div>

      {/* Children tree lines */}
      {children.length > 0 && (
        <div className="flex flex-col items-center">
          {/* Stem down from couple */}
          <div className="h-5 w-0.5 bg-slate-300" />

          <div className="flex items-start justify-center">
            {children.map((child, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === children.length - 1;
              const isOnly = children.length === 1;
              const hasPartner = graphIndex.getPartners(child.id).some((p) => p.partner);
              const lineOffsetClass = hasPartner ? 'left-[62px]' : 'left-1/2 -translate-x-1/2';

              return (
                <div key={child.id} className="relative flex flex-col items-center px-2.5 pt-5">
                  {/* Horizontal connector bar */}
                  {!isOnly && (
                    <div
                      className={`absolute top-0 h-0.5 bg-slate-300 ${
                        isFirst
                          ? hasPartner
                            ? 'left-[62px] right-0'
                            : 'left-1/2 right-0'
                          : isLast
                          ? hasPartner
                            ? 'left-0 right-[calc(100%-62px)]'
                            : 'left-0 right-1/2'
                          : 'left-0 right-0'
                      }`}
                    />
                  )}
                  {/* Vertical drop line directly into child's photo card center */}
                  <div className={`absolute top-0 h-5 w-0.5 bg-slate-300 ${lineOffsetClass}`} />

                  <TreeBranch
                    personId={child.id}
                    graphIndex={graphIndex}
                    onSelect={onSelect}
                    visited={nextVisited}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FamilyTreeChart({ rootId, persons, graphIndex, onSelect }) {
  // Jika rootId belum ditentukan, pilih orang paling atas (tanpa orang tua)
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

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-6 shadow-sm">
      <div className="mx-auto flex w-max min-w-full justify-center">
        <TreeBranch
          personId={effectiveRootId}
          graphIndex={graphIndex}
          onSelect={onSelect}
        />
      </div>
    </div>
  );
}
