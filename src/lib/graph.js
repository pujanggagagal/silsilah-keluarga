/**
 * Membangun indeks graf DAG di memori untuk navigasi ego-centric dan BFS Cek Hubungan.
 */
export function buildGraphIndex(persons = [], unions = [], unionChildren = []) {
  const personMap = new Map();
  for (const p of persons) personMap.set(p.id, p);

  const unionMap = new Map();
  const unionsByPerson = new Map();
  for (const u of unions) {
    unionMap.set(u.id, u);
    for (const pid of [u.partner_a_id, u.partner_b_id]) {
      if (!pid) continue;
      if (!unionsByPerson.has(pid)) unionsByPerson.set(pid, []);
      unionsByPerson.get(pid).push(u);
    }
  }

  const childrenByUnion = new Map();
  const parentUnionsByChild = new Map();
  for (const uc of unionChildren) {
    if (!childrenByUnion.has(uc.union_id)) childrenByUnion.set(uc.union_id, []);
    childrenByUnion.get(uc.union_id).push(uc);

    if (!parentUnionsByChild.has(uc.child_id)) parentUnionsByChild.set(uc.child_id, []);
    parentUnionsByChild.get(uc.child_id).push(uc);
  }

  function getPartners(personId) {
    const res = [];
    for (const u of unionsByPerson.get(personId) || []) {
      const otherId = u.partner_a_id === personId ? u.partner_b_id : u.partner_a_id;
      res.push({
        union: u,
        partner: otherId ? personMap.get(otherId) || null : null,
      });
    }
    return res;
  }

  function getParents(personId) {
    const seen = new Set();
    const res = [];
    for (const uc of parentUnionsByChild.get(personId) || []) {
      const u = unionMap.get(uc.union_id);
      if (!u) continue;
      for (const pid of [u.partner_a_id, u.partner_b_id]) {
        if (pid && !seen.has(pid) && personMap.has(pid)) {
          seen.add(pid);
          res.push({ person: personMap.get(pid), relation_type: uc.relation_type });
        }
      }
    }
    return res;
  }

  function getBirthSortKey(person) {
    if (person?.birth_date) return person.birth_date;
    if (person?.birth_year) return `${person.birth_year}-99-99`;
    return '9999-99-99';
  }

  function getChildren(personId) {
    const seen = new Set();
    const res = [];
    for (const u of unionsByPerson.get(personId) || []) {
      for (const uc of childrenByUnion.get(u.id) || []) {
        if (!seen.has(uc.child_id) && personMap.has(uc.child_id)) {
          seen.add(uc.child_id);
          res.push({ person: personMap.get(uc.child_id), relation_type: uc.relation_type, union_id: u.id });
        }
      }
    }
    res.sort((a, b) => getBirthSortKey(a.person).localeCompare(getBirthSortKey(b.person)));
    return res;
  }

  return { personMap, unionMap, getPartners, getParents, getChildren, unionsByPerson };
}

/**
 * Mengambil generasi atas & bawah di sekitar pivot person (ego-centric).
 */
export function getEgoGenerations(pivotId, index, maxUp = 2, maxDown = 2) {
  if (!pivotId || !index.personMap.has(pivotId)) {
    return { ancestors: [], pivot: null, partners: [], descendants: [] };
  }

  const visitedUp = new Set([pivotId]);
  const ancestors = [];
  let frontierUp = [pivotId];
  for (let level = 1; level <= maxUp; level++) {
    const next = [];
    const levelPersons = [];
    for (const pid of frontierUp) {
      for (const { person } of index.getParents(pid)) {
        if (!visitedUp.has(person.id)) {
          visitedUp.add(person.id);
          next.push(person.id);
          levelPersons.push(person);
        }
      }
    }
    if (levelPersons.length > 0) ancestors.unshift({ level, persons: levelPersons });
    frontierUp = next;
    if (frontierUp.length === 0) break;
  }

  const visitedDown = new Set([pivotId]);
  const descendants = [];
  let frontierDown = [pivotId];
  for (let level = 1; level <= maxDown; level++) {
    const next = [];
    const levelPersons = [];
    for (const pid of frontierDown) {
      for (const { person } of index.getChildren(pid)) {
        if (!visitedDown.has(person.id)) {
          visitedDown.add(person.id);
          next.push(person.id);
          levelPersons.push(person);
        }
      }
    }
    if (levelPersons.length > 0) descendants.push({ level, persons: levelPersons });
    frontierDown = next;
    if (frontierDown.length === 0) break;
  }

  return {
    ancestors,
    pivot: index.personMap.get(pivotId),
    partners: index.getPartners(pivotId),
    descendants,
  };
}

/**
 * BFS jalur terpendek antar dua anggota (Cek Hubungan).
 */
export function findShortestRelationPath(startId, targetId, index) {
  if (!startId || !targetId || !index.personMap.has(startId) || !index.personMap.has(targetId)) {
    return null;
  }
  if (startId === targetId) {
    return [{ person: index.personMap.get(startId), step: 'Orang yang sama' }];
  }

  const queue = [{ id: startId, path: [{ person: index.personMap.get(startId), step: 'Mulai' }] }];
  const visited = new Set([startId]);

  while (queue.length > 0) {
    const current = queue.shift();
    const neighbors = [];

    for (const { partner } of index.getPartners(current.id)) {
      if (partner) neighbors.push({ id: partner.id, step: 'pasangan' });
    }
    for (const { person } of index.getParents(current.id)) {
      neighbors.push({ id: person.id, step: 'orang tua' });
    }
    for (const { person } of index.getChildren(current.id)) {
      neighbors.push({ id: person.id, step: 'anak' });
    }

    for (const nb of neighbors) {
      if (visited.has(nb.id)) continue;
      const nextPath = [...current.path, { person: index.personMap.get(nb.id), step: nb.step }];
      if (nb.id === targetId) return nextPath;
      visited.add(nb.id);
      queue.push({ id: nb.id, path: nextPath });
    }
  }

  return null;
}

export function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportPersonsToCsv(persons = []) {
  const headers = [
    'id',
    'full_name',
    'nickname',
    'gender',
    'birth_date',
    'birth_year',
    'is_living',
    'address',
    'phone_wa',
    'instagram',
    'tiktok',
    'photo_path',
  ];
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = persons.map((p) => headers.map((h) => escape(p[h])).join(','));
  return [headers.join(','), ...rows].join('\n');
}
