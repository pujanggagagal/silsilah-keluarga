import { useRef, useState } from 'react';
import {
  X,
  Crosshair,
  Camera,
  Phone,
  MapPin,
  Instagram,
  Music2,
  Trash2,
  UserPlus,
  Heart,
  Users,
  Pencil,
} from 'lucide-react';
import { getAvatarUrl } from '../lib/supabase';
import { compressAvatarToWebP, formatSocialLink, formatWaLink } from '../lib/image';

function MiniChipAvatar({ person, tone = 'slate' }) {
  const url = getAvatarUrl(person?.photo_path);
  if (url) {
    return (
      <img
        src={url}
        alt={person.full_name}
        className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-white"
      />
    );
  }
  const bg =
    tone === 'rose'
      ? 'bg-rose-200 text-rose-800'
      : tone === 'emerald'
      ? 'bg-emerald-200 text-emerald-800'
      : 'bg-slate-200 text-slate-700';
  return (
    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-bold ${bg}`}>
      {person?.full_name?.slice(0, 1).toUpperCase() || '?'}
    </span>
  );
}

export default function PersonDetailSheet({
  person,
  allPersons,
  graphIndex,
  onClose,
  onFocus,
  onSetMaster,
  onEdit,
  onSoftDelete,
  onUploadAvatar,
  onAddPartner,
  onRemovePartner,
  onAddChild,
  onQuickCreateRelation,
  canEdit = false,
}) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [partnerId, setPartnerId] = useState('');
  const [childId, setChildId] = useState('');
  const [relationQuery, setRelationQuery] = useState('');
  const [childUnionId, setChildUnionId] = useState('');
  const [childType, setChildType] = useState('kandung');
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  if (!person) return null;

  const avatarUrl = getAvatarUrl(person.photo_path);
  const waLink = formatWaLink(person.phone_wa);
  const igLink = formatSocialLink(person.instagram, 'instagram');
  const ttLink = formatSocialLink(person.tiktok, 'tiktok');
  const partners = graphIndex.getPartners(person.id);
  const parents = graphIndex.getParents(person.id);
  const children = graphIndex.getChildren(person.id);

  const otherPersons = allPersons.filter((p) => {
    if (p.id === person.id) return false;
    const q = relationQuery.trim().toLowerCase();
    if (!q) return true;
    return p.full_name?.toLowerCase().includes(q) || p.nickname?.toLowerCase().includes(q);
  });

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const webpBlob = await compressAvatarToWebP(file, 320, 0.8);
      await onUploadAvatar(person, webpBlob);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleAddPartner() {
    if (!partnerId) return;
    setBusy(true);
    try {
      await onAddPartner(person.id, partnerId === '__unknown__' ? null : partnerId);
      setPartnerId('');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddChild() {
    if (!childId) return;
    setBusy(true);
    try {
      const unionId = childUnionId || partners[0]?.union?.id || null;
      await onAddChild(person.id, unionId, childId, childType);
      setChildId('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Detail Anggota</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-4">
          {/* Profile */}
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  title="Ketuk untuk memperbesar foto"
                  className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <img
                    src={avatarUrl}
                    alt={person.full_name}
                    className="h-20 w-20 rounded-2xl object-cover ring-1 ring-slate-200 transition hover:opacity-90"
                  />
                </button>
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-emerald-100 text-2xl font-bold text-emerald-700">
                  {person.full_name?.slice(0, 1).toUpperCase()}
                </div>
              )}
              {canEdit && (
                <>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    title="Upload / ganti foto wajah (otomatis WebP 1:1)"
                    className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-white bg-emerald-600 text-white shadow hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold leading-snug text-slate-900">
                  {person.full_name}
                </h3>
                {!person.is_living && (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                    Alm.
                  </span>
                )}
              </div>
              {person.nickname && (
                <p className="text-sm text-slate-500">Panggilan: {person.nickname}</p>
              )}
              {(person.birth_date || person.birth_year) && (
                <p className="text-xs text-slate-600">
                  Lahir: {person.birth_date || `~${person.birth_year}`}
                </p>
              )}
              {uploading && <p className="text-xs text-emerald-600">Mengompresi &amp; mengunggah WebP...</p>}
            </div>
          </div>

          {/* Info Links */}
          <div className="flex flex-wrap gap-2">
            {person.address && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700">
                <MapPin className="h-3.5 w-3.5" />
                {person.address}
              </span>
            )}
            {waLink && (
              <a
                href={waLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
              >
                <Phone className="h-3.5 w-3.5" />
                WA: {person.phone_wa}
              </a>
            )}
            {igLink && (
              <a
                href={igLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-pink-50 px-2.5 py-1.5 text-xs font-medium text-pink-700 hover:bg-pink-100"
              >
                <Instagram className="h-3.5 w-3.5" />
                {person.instagram}
              </a>
            )}
            {ttLink && (
              <a
                href={ttLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Music2 className="h-3.5 w-3.5" />
                {person.tiktok}
              </a>
            )}
          </div>

          {/* Tombol Jadikan Master di Pohon Silsilah (semua mode) */}
          {onSetMaster && (
            <button
              type="button"
              onClick={() => onSetMaster(person.id)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              <Crosshair className="h-4 w-4" />
              Jadikan Master di Pohon Silsilah
            </button>
          )}

          {/* Primary Actions (hanya Mode Edit) */}
          {canEdit && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onEdit(person)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Data
              </button>
              <button
                type="button"
                onClick={() => onSoftDelete(person)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Aman
              </button>
            </div>
          )}

          {/* Orang Tua */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Users className="h-3.5 w-3.5" /> Orang Tua ({parents.length})
            </h4>
            {parents.length === 0 ? (
              <p className="text-xs text-slate-400">Belum terhubung ke orang tua.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {parents.map(({ person: par }) => (
                  <button
                    key={par.id}
                    type="button"
                    onClick={() => onFocus(par.id)}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 text-left text-sm font-semibold text-slate-800 hover:border-emerald-400 hover:text-emerald-700"
                  >
                    <MiniChipAvatar person={par} tone="slate" />
                    <span className="truncate">{par.full_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Filter Cepat Relasi (hanya Mode Edit) */}
          {canEdit && (
            <div className="border-t border-slate-100 pt-3">
              <input
                type="text"
                placeholder="Cari cepat nama untuk dihubungkan sebagai pasangan/anak..."
                value={relationQuery}
                onChange={(e) => setRelationQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {/* Pasangan */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Heart className="h-3.5 w-3.5" /> Pasangan ({partners.length})
              </h4>
              {canEdit && onQuickCreateRelation && (
                <button
                  type="button"
                  onClick={() => onQuickCreateRelation(person.id, 'partner')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                >
                  <UserPlus className="h-3 w-3" /> Input Pasangan Baru
                </button>
              )}
            </div>
            {partners.length > 0 && (
              <div className="flex flex-col gap-2">
                {partners.map(({ union, partner }) => (
                  <div
                    key={union.id}
                    className="flex w-full items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-2 text-sm font-semibold text-rose-900"
                  >
                    {partner && <MiniChipAvatar person={partner} tone="rose" />}
                    <button
                      type="button"
                      onClick={() => partner && onFocus(partner.id)}
                      className="min-w-0 flex-1 truncate text-left hover:underline"
                    >
                      {partner ? partner.full_name : 'Pasangan belum diketahui'}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        title="Hapus relasi pasangan ini"
                        onClick={() => onRemovePartner?.(union, partner)}
                        className="ml-0.5 rounded p-0.5 text-rose-500 hover:bg-rose-100 hover:text-rose-700"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {canEdit && (
              <div className="flex gap-2">
                <select
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">+ Hubungkan pasangan...</option>
                  <option value="__unknown__">(Pasangan belum diketahui)</option>
                  {otherPersons.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!partnerId || busy}
                  onClick={handleAddPartner}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Tambah
                </button>
              </div>
            )}
          </div>

          {/* Anak */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Users className="h-3.5 w-3.5" /> Anak ({children.length})
              </h4>
              {canEdit && onQuickCreateRelation && (
                <button
                  type="button"
                  onClick={() => onQuickCreateRelation(person.id, 'child')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                >
                  <UserPlus className="h-3 w-3" /> Input Anak Baru
                </button>
              )}
            </div>
            {children.length > 0 && (
              <div className="flex flex-col gap-2">
                {children.map(({ person: ch, relation_type }) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onFocus(ch.id)}
                    className="flex w-full items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-left text-sm font-semibold text-emerald-900 hover:border-emerald-400"
                  >
                    <MiniChipAvatar person={ch} tone="emerald" />
                    <span className="truncate">
                      {ch.full_name} {relation_type !== 'kandung' ? `(${relation_type})` : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {canEdit && (
              <>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={childId}
                    onChange={(e) => setChildId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-2 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">+ Hubungkan anak...</option>
                    {otherPersons.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={childType}
                    onChange={(e) => setChildType(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="kandung">Kandung</option>
                    <option value="angkat">Angkat</option>
                    <option value="tiri">Tiri</option>
                  </select>
                </div>
                {partners.length > 1 && (
                  <select
                    value={childUnionId}
                    onChange={(e) => setChildUnionId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                  >
                    {partners.map(({ union, partner }) => (
                      <option key={union.id} value={union.id}>
                        Dari pernikahan dengan: {partner ? partner.full_name : 'Belum diketahui'}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!childId || busy}
                  onClick={handleAddChild}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Hubungkan Sebagai Anak
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {previewOpen && avatarUrl && (
        <div
          onClick={() => setPreviewOpen(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            aria-label="Tutup foto"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={avatarUrl}
            alt={person.full_name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
          />
          <p className="mt-3 text-sm font-semibold text-white">{person.full_name}</p>
        </div>
      )}
    </div>
  );
}
