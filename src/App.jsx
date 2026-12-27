import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Database,
  Phone,
  MapPin,
  Instagram,
  Music2,
  GitCompareArrows,
  Download,
  Heart,
  ChevronDown,
  ChevronUp,
  History,
  RotateCcw,
  Camera,
  Home,
  Lock,
  Unlock,
} from 'lucide-react';
import { supabase, isSupabaseConfigured, getAvatarUrl } from './lib/supabase';
import { compressAvatarToWebP } from './lib/image';
import {
  buildGraphIndex,
  downloadFile,
  exportPersonsToCsv,
  getEgoGenerations,
} from './lib/graph';
import PersonDetailSheet from './components/PersonDetailSheet';
import RelationFinderModal from './components/RelationFinderModal';
import FamilyTreeChart from './components/FamilyTreeChart';

const INITIAL_FORM = {
  full_name: '',
  nickname: '',
  gender: 'unknown',
  birth_date: '',
  birth_year: '',
  is_living: true,
  address: '',
  phone_wa: '',
  instagram: '',
  tiktok: '',
  created_by_label: '',
};

function Avatar({ person, size = 'md' }) {
  const url = getAvatarUrl(person?.photo_path);
  const cls =
    size === 'lg'
      ? 'h-14 w-14 text-lg'
      : size === 'sm'
      ? 'h-9 w-9 text-xs'
      : 'h-11 w-11 text-sm';

  if (url) {
    return (
      <img
        src={url}
        alt={person.full_name}
        className={`${cls} shrink-0 rounded-full object-cover ring-1 ring-slate-200`}
      />
    );
  }
  return (
    <div
      className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700`}
    >
      {person?.full_name?.slice(0, 1).toUpperCase() || '?'}
    </div>
  );
}

function PersonMiniCard({ person, highlight = false, subtitle, onClick }) {
  return (
    <button
      type="button"
      onClick={() => onClick(person)}
      className={`flex w-full max-w-[230px] items-center gap-2.5 rounded-xl border p-2.5 text-left shadow-sm transition ${
        highlight
          ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
          : 'border-slate-200 bg-white hover:border-emerald-400'
      }`}
    >
      <Avatar person={person} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-xs font-semibold text-slate-900">{person.full_name}</p>
          {!person.is_living && (
            <span className="shrink-0 rounded bg-slate-200 px-1 py-0.5 text-[10px] text-slate-600">
              Alm.
            </span>
          )}
        </div>
        <p className="truncate text-[11px] text-slate-500">
          {subtitle || person.nickname || (person.birth_year ? `~${person.birth_year}` : person.birth_date || 'Ketuk untuk detail')}
        </p>
      </div>
    </button>
  );
}

export default function App() {
  const [persons, setPersons] = useState([]);
  const [deletedPersons, setDeletedPersons] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [branches, setBranches] = useState([]);
  const [unions, setUnions] = useState([]);
  const [unionChildren, setUnionChildren] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const [tab, setTab] = useState('semua'); // 'semua' | 'fokus' | 'riwayat'
  const [pivotId, setPivotId] = useState(null);
  const [depthUp, setDepthUp] = useState(2);
  const [depthDown, setDepthDown] = useState(2);

  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState(null);
  const [formRelationContext, setFormRelationContext] = useState(null); // null | 'parent' | 'partner' | 'child'
  const [parentTargetPersonId, setParentTargetPersonId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formPhotoFile, setFormPhotoFile] = useState(null);
  const [formPhotoPreview, setFormPhotoPreview] = useState('');
  const [saving, setSaving] = useState(false);

  const [selectedPersonId, setSelectedPersonId] = useState(null);
  const [treeRootOverrideId, setTreeRootOverrideId] = useState(null);
  const [treeTrail, setTreeTrail] = useState([]);
  const [treeSearch, setTreeSearch] = useState('');
  const [showRelationModal, setShowRelationModal] = useState(false);
  const [showBackupMenu, setShowBackupMenu] = useState(false);
  const [canEdit, setCanEdit] = useState(() => localStorage.getItem('silsilah_edit_unlocked') === '1');
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [editPassword, setEditPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');

  function handleUnlockSubmit(e) {
    e.preventDefault();
    if (editPassword === 'keluargaku') {
      setCanEdit(true);
      localStorage.setItem('silsilah_edit_unlocked', '1');
      setShowUnlockModal(false);
      setEditPassword('');
      setUnlockError('');
      flashNotice('Mode Edit aktif.');
    } else {
      setUnlockError('Password salah.');
    }
  }

  function handleLockEdit() {
    setCanEdit(false);
    localStorage.removeItem('silsilah_edit_unlocked');
    setShowForm(false);
    setTab('fokus');
    flashNotice('Kembali ke Mode Pengunjung (baca saja).');
  }

  async function loadData() {
    if (!supabase) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [branchRes, personRes, deletedRes, unionRes, childRes, logRes] = await Promise.all([
        supabase.from('branches').select('*').is('deleted_at', null).order('created_at', { ascending: true }),
        supabase
          .from('persons')
          .select('*')
          .is('deleted_at', null)
          .order('full_name', { ascending: true })
          .range(0, 999),
        supabase
          .from('persons')
          .select('*')
          .not('deleted_at', 'is', null)
          .order('deleted_at', { ascending: false })
          .range(0, 99),
        supabase.from('unions').select('*').is('deleted_at', null).range(0, 999),
        supabase.from('union_children').select('*').is('deleted_at', null).range(0, 999),
        supabase
          .from('audit_log')
          .select('*')
          .order('created_at', { ascending: false })
          .range(0, 99),
      ]);
      if (branchRes.error) throw branchRes.error;
      if (personRes.error) throw personRes.error;
      if (deletedRes.error) throw deletedRes.error;
      if (unionRes.error) throw unionRes.error;
      if (childRes.error) throw childRes.error;
      if (logRes.error) throw logRes.error;

      const loadedPersons = personRes.data || [];
      const loadedBranches = branchRes.data || [];
      setBranches(loadedBranches);
      setPersons(loadedPersons);
      setDeletedPersons(deletedRes.data || []);
      setUnions(unionRes.data || []);
      setUnionChildren(childRes.data || []);
      setAuditLogs(logRes.data || []);
      const defaultRootId = loadedBranches[0]?.root_person_id;
      setPivotId((prev) =>
        prev && loadedPersons.some((p) => p.id === prev)
          ? prev
          : defaultRootId && loadedPersons.some((p) => p.id === defaultRootId)
          ? defaultRootId
          : loadedPersons[0]?.id || null
      );
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memuat data dari Supabase.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const graphIndex = useMemo(
    () => buildGraphIndex(persons, unions, unionChildren),
    [persons, unions, unionChildren]
  );

  const ego = useMemo(
    () => getEgoGenerations(pivotId, graphIndex, depthUp, depthDown),
    [pivotId, graphIndex, depthUp, depthDown]
  );

  const selectedPerson = selectedPersonId ? graphIndex.personMap.get(selectedPersonId) || null : null;

  function flashNotice(msg) {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(''), 3500);
  }

  function openNewForm(relationContext = null) {
    setEditingPersonId(null);
    setFormRelationContext(relationContext);
    setParentTargetPersonId(pivotId);
    setForm(INITIAL_FORM);
    setFormPhotoFile(null);
    setFormPhotoPreview('');
    setShowForm(true);
  }

  function openEditForm(person) {
    setSelectedPersonId(null);
    setEditingPersonId(person.id);
    setFormRelationContext(null);
    setFormPhotoFile(null);
    setFormPhotoPreview(getAvatarUrl(person.photo_path) || '');
    setForm({
      full_name: person.full_name || '',
      nickname: person.nickname || '',
      gender: person.gender || 'unknown',
      birth_date: person.birth_date || '',
      birth_year: person.birth_year ? String(person.birth_year) : '',
      is_living: Boolean(person.is_living),
      address: person.address || '',
      phone_wa: person.phone_wa || '',
      instagram: person.instagram || '',
      tiktok: person.tiktok || '',
      created_by_label: person.created_by_label || '',
    });
    setShowForm(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!supabase || !form.full_name.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const defaultBranchId = branches[0]?.id || null;
      const payload = {
        full_name: form.full_name.trim(),
        nickname: form.nickname.trim() || null,
        gender: form.gender,
        birth_date: form.birth_date || null,
        birth_year: form.birth_year ? Number(form.birth_year) : null,
        is_living: form.is_living,
        address: form.address.trim() || null,
        phone_wa: form.phone_wa.trim() || null,
        instagram: form.instagram.trim() || null,
        tiktok: form.tiktok.trim() || null,
        created_by_label: form.created_by_label.trim() || null,
      };

      if (editingPersonId) {
        const oldData = graphIndex.personMap.get(editingPersonId);
        let photoPathToSave = oldData?.photo_path || null;
        if (formPhotoFile) {
          const webpBlob = await compressAvatarToWebP(formPhotoFile, 320, 0.8);
          const newPath = `${editingPersonId}/${Date.now()}.webp`;
          const { error: upErr } = await supabase.storage
            .from('avatars')
            .upload(newPath, webpBlob, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
          if (upErr) throw upErr;
          if (oldData?.photo_path) {
            await supabase.storage.from('avatars').remove([oldData.photo_path]);
          }
          photoPathToSave = newPath;
        }
        const { data, error } = await supabase
          .from('persons')
          .update({ ...payload, photo_path: photoPathToSave })
          .eq('id', editingPersonId)
          .select()
          .single();
        if (error) throw error;
        await supabase.from('audit_log').insert({
          entity_type: 'persons',
          entity_id: editingPersonId,
          branch_id: oldData?.primary_branch_id || defaultBranchId,
          actor_label: payload.created_by_label || 'keluarga',
          action: 'update',
          old_value_json: oldData,
          new_value_json: data,
        });
        flashNotice('Data anggota berhasil diperbarui.');
      } else {
        // Cegah input nama ganda atau mirip (fuzzy match ringan: abaikan gelar H./Hj./Alm.)
        const stripTitle = (str) =>
          (str || '')
            .toLowerCase()
            .replace(/\b(h|hj|alm|almarhum|almarhumah|dr|drs|ir|kh)\b\.?/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const normalizedNewName = stripTitle(payload.full_name);
        const duplicate = persons.find((p) => {
          const existing = stripTitle(p.full_name);
          if (!existing || !normalizedNewName) return false;
          return (
            existing === normalizedNewName ||
            (normalizedNewName.length >= 6 &&
              (existing.includes(normalizedNewName) || normalizedNewName.includes(existing)))
          );
        });
        if (duplicate) {
          throw new Error(
            `Data mirip "${duplicate.full_name}" sudah ada di silsilah! Periksa dulu agar tidak double.`
          );
        }

        // Kunci maksimal 2 orang tua per orang
        if (formRelationContext === 'parent') {
          const targetChildId = parentTargetPersonId || pivotId;
          const existingParents = graphIndex.getParents(targetChildId);
          if (existingParents.length >= 2) {
            throw new Error(
              'Orang tua sudah lengkap (2 orang). Tidak bisa menambahkan orang tua lagi.'
            );
          }
        }

        const { data, error } = await supabase
          .from('persons')
          .insert({ ...payload, primary_branch_id: defaultBranchId })
          .select()
          .single();
        if (error) throw error;
        if (formPhotoFile && data?.id) {
          const webpBlob = await compressAvatarToWebP(formPhotoFile, 320, 0.8);
          const newPath = `${data.id}/${Date.now()}.webp`;
          const { error: upErr } = await supabase.storage
            .from('avatars')
            .upload(newPath, webpBlob, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
          if (!upErr) {
            await supabase.from('persons').update({ photo_path: newPath }).eq('id', data.id);
          }
        }
        if (defaultBranchId && data?.id) {
          await supabase.from('person_branches').insert({
            person_id: data.id,
            branch_id: defaultBranchId,
            role_in_branch: 'asal',
          });
        }
        await supabase.from('audit_log').insert({
          entity_type: 'persons',
          entity_id: data.id,
          branch_id: defaultBranchId,
          actor_label: payload.created_by_label || 'keluarga',
          action: 'create',
          new_value_json: data,
        });
        if (!pivotId) {
          setPivotId(data.id);
        } else if (formRelationContext === 'partner') {
          await supabase.from('unions').insert({
            partner_a_id: pivotId,
            partner_b_id: data.id,
            status: 'menikah',
            branch_id: defaultBranchId,
          });
        } else if (formRelationContext === 'child') {
          let unionId = graphIndex.getPartners(pivotId)[0]?.union?.id || null;
          if (!unionId) {
            const { data: uData } = await supabase
              .from('unions')
              .insert({
                partner_a_id: pivotId,
                partner_b_id: null,
                status: 'tidak_diketahui',
                branch_id: defaultBranchId,
              })
              .select()
              .single();
            unionId = uData?.id || null;
          }
          if (unionId) {
            await supabase.from('union_children').insert({
              union_id: unionId,
              child_id: data.id,
              relation_type: 'kandung',
            });
          }
        } else if (formRelationContext === 'sibling') {
          const pivotParentUc = unionChildren.find((uc) => uc.child_id === pivotId);
          if (!pivotParentUc?.union_id) {
            throw new Error(
              'Untuk menambah Kakak/Adik, tambahkan minimal 1 Orang Tua pada fokus saat ini terlebih dahulu.'
            );
          }
          await supabase.from('union_children').insert({
            union_id: pivotParentUc.union_id,
            child_id: data.id,
            relation_type: 'kandung',
          });
        } else if (formRelationContext === 'parent') {
          const targetChildId = parentTargetPersonId || pivotId;
          // Cek apakah target anak sudah punya union orang tua yang partner_b_id-nya masih kosong
          const existingParentUc = unionChildren.find((uc) => {
            if (uc.child_id !== targetChildId) return false;
            const u = graphIndex.unionMap.get(uc.union_id);
            return u && !u.partner_b_id;
          });

          if (existingParentUc) {
            await supabase
              .from('unions')
              .update({ partner_b_id: data.id, status: 'menikah' })
              .eq('id', existingParentUc.union_id);
          } else {
            const { data: pUnion } = await supabase
              .from('unions')
              .insert({
                partner_a_id: data.id,
                partner_b_id: null,
                status: 'tidak_diketahui',
                branch_id: defaultBranchId,
              })
              .select()
              .single();
            if (pUnion?.id) {
              await supabase.from('union_children').insert({
                union_id: pUnion.id,
                child_id: targetChildId,
                relation_type: 'kandung',
              });
            }
          }
        }

        flashNotice('Anggota keluarga berhasil ditambahkan.');
      }

      setForm(INITIAL_FORM);
      setFormPhotoFile(null);
      setFormPhotoPreview('');
      setEditingPersonId(null);
      setFormRelationContext(null);
      setShowForm(false);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSetRootPerson(person) {
    if (!supabase || !branches[0]?.id || !person?.id) return;
    setErrorMsg('');
    try {
      const { error } = await supabase
        .from('branches')
        .update({ root_person_id: person.id })
        .eq('id', branches[0].id);
      if (error) throw error;
      flashNotice(`"${person.full_name}" dijadikan tampilan awal keluarga.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyimpan tampilan awal.');
    }
  }

  async function handleSoftDelete(person) {
    if (!supabase) return;
    if (!window.confirm(`Hapus aman "${person.full_name}" dari daftar aktif? (Masih bisa dipulihkan admin)`)) {
      return;
    }
    setErrorMsg('');
    try {
      const { error } = await supabase
        .from('persons')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', person.id);
      if (error) throw error;
      await supabase.from('audit_log').insert({
        entity_type: 'persons',
        entity_id: person.id,
        branch_id: person.primary_branch_id,
        actor_label: 'keluarga',
        action: 'soft_delete',
        old_value_json: person,
      });
      setSelectedPersonId(null);
      flashNotice(`${person.full_name} telah disembunyikan (soft delete).`);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus data.');
    }
  }

  async function handleRestorePerson(person) {
    if (!supabase) return;
    setErrorMsg('');
    try {
      const { data, error } = await supabase
        .from('persons')
        .update({ deleted_at: null })
        .eq('id', person.id)
        .select()
        .single();
      if (error) throw error;
      await supabase.from('audit_log').insert({
        entity_type: 'persons',
        entity_id: person.id,
        branch_id: person.primary_branch_id,
        actor_label: 'keluarga',
        action: 'restore',
        old_value_json: person,
        new_value_json: data,
      });
      flashNotice(`${person.full_name} berhasil dipulihkan.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memulihkan data.');
    }
  }

  async function handleUploadAvatar(person, webpBlob) {
    if (!supabase) return;
    setErrorMsg('');
    try {
      const newPath = `${person.id}/${Date.now()}.webp`;
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(newPath, webpBlob, {
          contentType: 'image/webp',
          cacheControl: '31536000',
          upsert: false,
        });
      if (upErr) throw upErr;

      const { error: updErr } = await supabase
        .from('persons')
        .update({ photo_path: newPath })
        .eq('id', person.id);
      if (updErr) throw updErr;

      if (person.photo_path) {
        await supabase.storage.from('avatars').remove([person.photo_path]);
      }

      flashNotice(`Foto wajah diperbarui (${Math.round(webpBlob.size / 1024)} KB WebP).`);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengunggah foto wajah.');
    }
  }

  async function handleAddPartner(personId, otherPartnerId) {
    if (!supabase) return;
    setErrorMsg('');
    try {
      const defaultBranchId = branches[0]?.id || null;
      const { data, error } = await supabase
        .from('unions')
        .insert({
          partner_a_id: personId,
          partner_b_id: otherPartnerId,
          status: otherPartnerId ? 'menikah' : 'tidak_diketahui',
          branch_id: defaultBranchId,
        })
        .select()
        .single();
      if (error) throw error;
      await supabase.from('audit_log').insert({
        entity_type: 'unions',
        entity_id: data.id,
        branch_id: defaultBranchId,
        actor_label: 'keluarga',
        action: 'create',
        new_value_json: data,
      });
      flashNotice('Relasi pasangan berhasil dihubungkan.');
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghubungkan pasangan.');
    }
  }

  async function handleRemovePartner(union, partner) {
    if (!supabase || !union?.id) return;
    const label = partner ? partner.full_name : 'Pasangan belum diketahui';
    if (!window.confirm(`Hapus relasi pasangan dengan "${label}"?`)) return;
    setErrorMsg('');
    try {
      const { error } = await supabase
        .from('unions')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', union.id);
      if (error) throw error;
      await supabase.from('audit_log').insert({
        entity_type: 'unions',
        entity_id: union.id,
        branch_id: union.branch_id,
        actor_label: 'keluarga',
        action: 'soft_delete',
        old_value_json: union,
      });
      flashNotice(`Relasi pasangan "${label}" dihapus.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghapus relasi pasangan.');
    }
  }

  async function handleAddChild(parentPersonId, existingUnionId, childId, relationType) {
    if (!supabase) return;
    setErrorMsg('');
    try {
      let unionId = existingUnionId;
      const defaultBranchId = branches[0]?.id || null;

      if (!unionId) {
        const { data: newUnion, error: uErr } = await supabase
          .from('unions')
          .insert({
            partner_a_id: parentPersonId,
            partner_b_id: null,
            status: 'tidak_diketahui',
            branch_id: defaultBranchId,
          })
          .select()
          .single();
        if (uErr) throw uErr;
        unionId = newUnion.id;
      }

      const { data, error } = await supabase
        .from('union_children')
        .insert({
          union_id: unionId,
          child_id: childId,
          relation_type: relationType,
        })
        .select()
        .single();
      if (error) throw error;

      await supabase.from('audit_log').insert({
        entity_type: 'union_children',
        entity_id: data.id,
        branch_id: defaultBranchId,
        actor_label: 'keluarga',
        action: 'create',
        new_value_json: data,
      });
      flashNotice('Relasi anak berhasil dihubungkan.');
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menghubungkan anak (cek validasi anti-siklus).');
    }
  }

  function handleBackupJson() {
    const payload = {
      exported_at: new Date().toISOString(),
      version: 1,
      branches,
      persons,
      unions,
      union_children: unionChildren,
    };
    downloadFile(
      JSON.stringify(payload, null, 2),
      `silsilah-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    localStorage.setItem('silsilah_last_backup', new Date().toISOString());
    setShowBackupMenu(false);
    flashNotice('Backup JSON berhasil diunduh.');
  }

  function handleBackupCsv() {
    downloadFile(
      exportPersonsToCsv(persons),
      `silsilah-anggota-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    localStorage.setItem('silsilah_last_backup', new Date().toISOString());
    setShowBackupMenu(false);
    flashNotice('Backup CSV berhasil diunduh.');
  }

  const filteredPersons = persons.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.full_name?.toLowerCase().includes(q) ||
      p.nickname?.toLowerCase().includes(q) ||
      p.address?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">Silsilah Keluarga</h1>
              <p className="text-[11px] text-slate-500">{persons.length} anggota tercatat</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={persons.length < 2}
              onClick={() => setShowRelationModal(true)}
              title="Cek Hubungan (BFS)"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <GitCompareArrows className="h-4 w-4" />
              <span className="hidden sm:inline">Cek Hubungan</span>
            </button>

            <div className="relative">
              <button
                type="button"
                disabled={persons.length === 0}
                onClick={() => setShowBackupMenu((v) => !v)}
                title="Backup Data"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Backup</span>
              </button>
              {showBackupMenu && (
                <div className="absolute right-0 mt-1 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                  <button
                    type="button"
                    onClick={handleBackupJson}
                    className="block w-full rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100"
                  >
                    Unduh JSON (Penuh)
                  </button>
                  <button
                    type="button"
                    onClick={handleBackupCsv}
                    className="block w-full rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100"
                  >
                    Unduh CSV (Excel)
                  </button>
                </div>
              )}
            </div>

            {canEdit ? (
              <button
                type="button"
                onClick={handleLockEdit}
                title="Keluar dari Mode Edit"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
              >
                <Unlock className="h-4 w-4" />
                <span className="hidden sm:inline">Mode Edit</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setUnlockError('');
                  setEditPassword('');
                  setShowUnlockModal(true);
                }}
                title="Masuk Mode Edit"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Lock className="h-4 w-4" />
                <span className="hidden sm:inline">Edit</span>
              </button>
            )}

            {canEdit && persons.length === 0 && (
              <button
                type="button"
                disabled={!isSupabaseConfigured}
                onClick={openNewForm}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah</span>
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="mx-auto flex max-w-4xl gap-1 px-4">
          <button
            type="button"
            onClick={() => setTab('semua')}
            className={`border-b-2 px-3 py-2 text-xs font-semibold transition ${
              tab === 'semua'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Pohon Silsilah
          </button>
          <button
            type="button"
            onClick={() => setTab('fokus')}
            className={`border-b-2 px-3 py-2 text-xs font-semibold transition ${
              tab === 'fokus'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Kartu Keluarga
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setTab('riwayat')}
              className={`inline-flex items-center gap-1 border-b-2 px-3 py-2 text-xs font-semibold transition ${
                tab === 'riwayat'
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Riwayat
              {deletedPersons.length > 0 && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  {deletedPersons.length}
                </span>
              )}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-5">
        {!isSupabaseConfigured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="mb-1 flex items-center gap-2 font-semibold">
              <Database className="h-4 w-4" />
              Supabase Belum Terhubung
            </div>
            <p className="text-amber-800">
              Isi <code className="rounded bg-amber-100 px-1">.env.local</code> dengan URL &amp; Publishable key Supabase Anda.
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        {noticeMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {noticeMsg}
          </div>
        )}

        {showForm && (
          <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">
              {editingPersonId
                ? 'Edit Anggota Keluarga'
                : formRelationContext === 'child'
                ? `Tambah Anak dari ${ego.pivot?.full_name || ''}`
                : formRelationContext === 'partner'
                ? `Tambah Pasangan dari ${ego.pivot?.full_name || ''}`
                : formRelationContext === 'sibling'
                ? `Tambah Kakak/Adik dari ${ego.pivot?.full_name || ''}`
                : formRelationContext === 'parent'
                ? 'Tambah Orang Tua'
                : 'Tambah Anggota Keluarga'}
            </h2>
            {!editingPersonId && formRelationContext === 'parent' && ego.pivot && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <label className="mb-1 block text-xs font-semibold text-emerald-900">
                  Orang tua dari siapa?
                </label>
                <select
                  value={parentTargetPersonId || ego.pivot.id}
                  onChange={(e) => setParentTargetPersonId(e.target.value)}
                  className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                >
                  <option value={ego.pivot.id}>{ego.pivot.full_name}</option>
                  {ego.partners
                    .filter((item) => item.partner)
                    .map(({ partner }) => (
                      <option key={partner.id} value={partner.id}>
                        {partner.full_name} (Pasangan)
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
              {formPhotoPreview ? (
                <img
                  src={formPhotoPreview}
                  alt="Preview foto wajah"
                  className="h-14 w-14 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                  <Camera className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Camera className="h-3.5 w-3.5" />
                  <span>{formPhotoPreview ? 'Ganti Foto Wajah' : 'Pilih Foto Wajah'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setFormPhotoFile(f);
                      setFormPhotoPreview(URL.createObjectURL(f));
                    }}
                  />
                </label>
                <p className="text-[11px] text-slate-500">
                  Otomatis dipotong 1:1 &amp; dikompresi WebP (±20–40 KB) saat disimpan.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Nama lengkap *"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <input
                placeholder="Nama panggilan"
                value={form.nickname}
                onChange={(e) => setForm({ ...form, nickname: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <input
                type="date"
                title="Tanggal lahir (opsional)"
                value={form.birth_date}
                onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <input
                type="number"
                placeholder="Tahun lahir saja (mis. 1965)"
                value={form.birth_year}
                onChange={(e) => setForm({ ...form, birth_year: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <select
                value={form.is_living ? 'true' : 'false'}
                onChange={(e) => setForm({ ...form, is_living: e.target.value === 'true' })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="true">Status: Hidup</option>
                <option value="false">Status: Almarhum</option>
              </select>
              <input
                placeholder="No WhatsApp (mis. 0812...)"
                value={form.phone_wa}
                onChange={(e) => setForm({ ...form, phone_wa: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <input
                placeholder="Alamat"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2 focus:border-emerald-500 focus:outline-none"
              />
              <input
                placeholder="Instagram (@username atau URL)"
                value={form.instagram}
                onChange={(e) => setForm({ ...form, instagram: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <input
                placeholder="TikTok (@username atau URL)"
                value={form.tiktok}
                onChange={(e) => setForm({ ...form, tiktok: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <input
                placeholder="Diisi oleh (nama singkat Anda, opsional)"
                value={form.created_by_label}
                onChange={(e) => setForm({ ...form, created_by_label: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingPersonId(null);
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Memuat data silsilah...</p>
        ) : tab === 'semua' ? (
          <section className="space-y-3">
            {/* Pengingat Backup Bulanan (hanya Mode Edit) */}
            {canEdit &&
              (() => {
                const last = localStorage.getItem('silsilah_last_backup');
                const daysSince = last
                  ? Math.floor((Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24))
                  : 999;
                if (daysSince < 30 || persons.length === 0) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span>
                      Pengingat: {last ? `Sudah ${daysSince} hari sejak backup terakhir.` : 'Belum ada backup lokal.'}
                    </span>
                    <button
                      type="button"
                      onClick={handleBackupJson}
                      className="rounded-lg bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700"
                    >
                      Backup JSON Sekarang
                    </button>
                  </div>
                );
              })()}

            {/* Cari Nama Cepat -> Lompat ke Pohon */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama untuk langsung lompat ke pohonnya..."
                value={treeSearch}
                onChange={(e) => setTreeSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none"
              />
              {treeSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                  {persons
                    .filter((p) => {
                      const q = treeSearch.trim().toLowerCase();
                      return (
                        p.full_name?.toLowerCase().includes(q) ||
                        p.nickname?.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 8)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setTreeRootOverrideId(p.id);
                          setTreeTrail((prev) =>
                            prev[prev.length - 1] === p.id ? prev : [...prev.slice(-4), p.id]
                          );
                          setTreeSearch('');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-emerald-50"
                      >
                        <Avatar person={p} size="sm" />
                        <span className="font-semibold text-slate-900">{p.full_name}</span>
                        {p.nickname && <span className="text-slate-400">({p.nickname})</span>}
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Breadcrumb / Jejak Jelajah */}
            {treeTrail.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    setTreeRootOverrideId(null);
                    setTreeTrail([]);
                  }}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Pohon Utama
                </button>
                {treeTrail.map((tid, i) => {
                  const tp = graphIndex.personMap.get(tid);
                  if (!tp) return null;
                  return (
                    <span key={`${tid}-${i}`} className="inline-flex items-center gap-1">
                      <span>→</span>
                      <button
                        type="button"
                        onClick={() => {
                          setTreeRootOverrideId(tid);
                          setTreeTrail((prev) => prev.slice(0, i + 1));
                        }}
                        className="hover:text-emerald-700 hover:underline"
                      >
                        {tp.full_name.split(' ')[0]}
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Ketuk kartu siapa saja untuk <strong>langsung menjadikannya Master</strong> pohon.
              </p>
              {treeRootOverrideId && (
                <button
                  type="button"
                  onClick={() => {
                    setTreeRootOverrideId(null);
                    setTreeTrail([]);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  <Home className="h-3.5 w-3.5" /> Kembali ke Pohon Utama
                </button>
              )}
            </div>
            <FamilyTreeChart
              rootId={treeRootOverrideId || branches[0]?.root_person_id}
              mainRootId={branches[0]?.root_person_id || persons.find((p) => graphIndex.getParents(p.id).length === 0)?.id || persons[0]?.id}
              persons={persons}
              graphIndex={graphIndex}
              onSelect={(id) => {
                const currentRoot =
                  treeRootOverrideId ||
                  branches[0]?.root_person_id ||
                  persons.find((p) => graphIndex.getParents(p.id).length === 0)?.id ||
                  persons[0]?.id;
                if (id === currentRoot) {
                  setSelectedPersonId(id);
                } else {
                  setTreeRootOverrideId(id);
                  setTreeTrail((prev) =>
                    prev[prev.length - 1] === id ? prev : [...prev.slice(-4), id]
                  );
                }
              }}
              onViewBranch={(parentId) => {
                setTreeRootOverrideId(parentId);
                setTreeTrail((prev) =>
                  prev[prev.length - 1] === parentId ? prev : [...prev.slice(-4), parentId]
                );
              }}
              onResetRoot={() => {
                setTreeRootOverrideId(null);
                setTreeTrail([]);
              }}
            />
          </section>
        ) : tab === 'fokus' ? (
          <section className="space-y-4">
            {!ego.pivot ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
                Belum ada anggota keluarga. Klik <strong>+ Tambah</strong> untuk mulai.
              </div>
            ) : (
              <div className="space-y-4">
                {/* 1. ORANG TUA (Naik ke atas) */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      ↑ Orang Tua
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openNewForm('parent')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-emerald-400 hover:text-emerald-700"
                      >
                        <Plus className="h-3 w-3" /> Orang Tua
                      </button>
                    )}
                  </div>
                  {graphIndex.getParents(ego.pivot.id).length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Belum ada data orang tua untuk {ego.pivot.full_name}.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {graphIndex.getParents(ego.pivot.id).map(({ person: par }) => (
                        <button
                          key={par.id}
                          type="button"
                          onClick={() => setPivotId(par.id)}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40"
                        >
                          <Avatar person={par} size="sm" />
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              {par.full_name} {!par.is_living ? '(Alm.)' : ''}
                            </p>
                            <p className="text-[11px] text-emerald-700">Ketuk untuk naik ↑</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. KELUARGA INTI (Suami / Istri) */}
                <div className="rounded-2xl border-2 border-emerald-200 bg-white p-4 shadow-sm">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Keluarga Inti (Saat Ini)
                    </span>
                    {canEdit && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSetRootPerson(ego.pivot)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            branches[0]?.root_person_id === ego.pivot.id
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-400 hover:text-emerald-700'
                          }`}
                        >
                          <Home className="h-3 w-3" />
                          {branches[0]?.root_person_id === ego.pivot.id ? 'Tampilan Awal' : 'Jadikan Awal'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openNewForm('partner')}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:border-rose-400"
                        >
                          <Plus className="h-3 w-3" /> Pasangan
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPersonId(ego.pivot.id)}
                      className="flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50/60 p-3 text-left transition hover:border-emerald-500"
                    >
                      <Avatar person={ego.pivot} size="lg" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-900">{ego.pivot.full_name}</p>
                          {!ego.pivot.is_living && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              Alm.
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-600">
                          {ego.pivot.nickname || 'Ketuk untuk detail / edit'}
                        </p>
                      </div>
                    </button>

                    {ego.partners.map(({ union, partner }) => (
                      <button
                        key={union.id}
                        type="button"
                        onClick={() => partner && setSelectedPersonId(partner.id)}
                        className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/40 p-3 text-left transition hover:border-rose-400"
                      >
                        {partner ? (
                          <>
                            <Avatar person={partner} size="lg" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-200 text-rose-500" />
                                <p className="truncate text-sm font-bold text-slate-900">{partner.full_name}</p>
                              </div>
                              <p className="truncate text-xs text-slate-600">
                                {partner.nickname || 'Pasangan — ketuk untuk detail'}
                              </p>
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-slate-400">
                            <Heart className="h-4 w-4 text-rose-300" />
                            <span>Pasangan belum diketahui</span>
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. DAFTAR ANAK (Turun ke bawah) */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      ↓ Daftar Anak ({graphIndex.getChildren(ego.pivot.id).length})
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openNewForm('child')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                      >
                        <Plus className="h-3 w-3" /> Tambah Anak
                      </button>
                    )}
                  </div>

                  {graphIndex.getChildren(ego.pivot.id).length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                      Belum ada anak tercatat. Klik <strong>+ Tambah Anak</strong> di atas.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {graphIndex.getChildren(ego.pivot.id).map(({ person: child, relation_type }, idx) => (
                        <div key={child.id} className="flex items-center gap-3 py-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedPersonId(child.id)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <Avatar person={child} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {child.full_name}
                                {!child.is_living ? ' (Alm.)' : ''}
                                {relation_type !== 'kandung' ? ` · ${relation_type}` : ''}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {child.nickname || child.birth_date || (child.birth_year ? `~${child.birth_year}` : 'Ketuk untuk detail')}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPivotId(child.id)}
                            className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50"
                          >
                            Buka ↓
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : tab === 'direktori' ? (
          <section className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama, panggilan, atau alamat..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2.5">
              {filteredPersons.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
                  Tidak ada anggota yang cocok.
                </div>
              ) : (
                filteredPersons.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setSelectedPersonId(person.id)}
                    className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition hover:border-emerald-400"
                  >
                    <Avatar person={person} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-900">{person.full_name}</h3>
                        {person.nickname && (
                          <span className="text-xs text-slate-500">({person.nickname})</span>
                        )}
                        {!person.is_living && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            Alm.
                          </span>
                        )}
                      </div>
                      {(person.birth_date || person.birth_year) && (
                        <p className="text-xs text-slate-500">
                          Lahir: {person.birth_date || `~${person.birth_year}`}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                        {person.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {person.address}
                          </span>
                        )}
                        {person.phone_wa && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {person.phone_wa}
                          </span>
                        )}
                        {person.instagram && (
                          <span className="inline-flex items-center gap-1">
                            <Instagram className="h-3.5 w-3.5 text-slate-400" />
                            {person.instagram}
                          </span>
                        )}
                        {person.tiktok && (
                          <span className="inline-flex items-center gap-1">
                            <Music2 className="h-3.5 w-3.5 text-slate-400" />
                            {person.tiktok}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            {/* Sampah / Soft Deleted Persons */}
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                Sampah / Data Terhapus ({deletedPersons.length})
              </h2>
              {deletedPersons.length === 0 ? (
                <p className="text-xs text-slate-400">Tidak ada anggota yang dihapus.</p>
              ) : (
                <div className="space-y-2">
                  {deletedPersons.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{p.full_name}</p>
                        <p className="text-[11px] text-slate-500">
                          Dihapus: {new Date(p.deleted_at).toLocaleString('id-ID')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestorePerson(p)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Pulihkan
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Audit Log */}
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                Riwayat Perubahan ({auditLogs.length})
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada riwayat perubahan.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {auditLogs.map((log) => {
                    const name =
                      log.new_value_json?.full_name ||
                      log.old_value_json?.full_name ||
                      log.entity_type;
                    const badgeClass =
                      log.action === 'soft_delete'
                        ? 'bg-red-100 text-red-700'
                        : log.action === 'restore'
                        ? 'bg-emerald-100 text-emerald-700'
                        : log.action === 'update'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-slate-100 text-slate-700';
                    const actionLabel =
                      log.action === 'soft_delete'
                        ? 'Hapus Aman'
                        : log.action === 'restore'
                        ? 'Pulihkan'
                        : log.action === 'update'
                        ? 'Edit'
                        : 'Tambah';
                    return (
                      <div key={log.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass}`}>
                              {actionLabel}
                            </span>
                            <span className="font-medium text-slate-800">{name}</span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Oleh: {log.actor_label || 'keluarga'} · Tabel: {log.entity_type}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {new Date(log.created_at).toLocaleString('id-ID')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {selectedPerson && (
        <PersonDetailSheet
          person={selectedPerson}
          allPersons={persons}
          graphIndex={graphIndex}
          onClose={() => setSelectedPersonId(null)}
          onFocus={(id) => {
            setPivotId(id);
            setTab('fokus');
            setSelectedPersonId(null);
          }}
          onSetMaster={(id) => {
            setTreeRootOverrideId(id);
            setTab('semua');
            setSelectedPersonId(null);
          }}
          onEdit={openEditForm}
          onSoftDelete={handleSoftDelete}
          onUploadAvatar={handleUploadAvatar}
          onAddPartner={handleAddPartner}
          onRemovePartner={handleRemovePartner}
          onAddChild={handleAddChild}
          onQuickCreateRelation={(targetPersonId, relationType) => {
            setSelectedPersonId(null);
            setPivotId(targetPersonId);
            setEditingPersonId(null);
            setFormRelationContext(relationType);
            setParentTargetPersonId(targetPersonId);
            setForm(INITIAL_FORM);
            setFormPhotoFile(null);
            setFormPhotoPreview('');
            setShowForm(true);
          }}
          canEdit={canEdit}
        />
      )}

      {showRelationModal && (
        <RelationFinderModal
          persons={persons}
          graphIndex={graphIndex}
          onClose={() => setShowRelationModal(false)}
          onJumpFocus={(id) => {
            setPivotId(id);
            setTab('fokus');
          }}
        />
      )}

      {showUnlockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleUnlockSubmit}
            className="w-full max-w-xs space-y-3 rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Lock className="h-4 w-4 text-emerald-600" />
              Masuk Mode Edit
            </div>
            <p className="text-xs text-slate-500">
              Masukkan password keluarga untuk menambah atau mengubah data.
            </p>
            <input
              type="password"
              autoFocus
              required
              placeholder="Password..."
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
            {unlockError && <p className="text-xs text-red-600">{unlockError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUnlockModal(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                Masuk
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
