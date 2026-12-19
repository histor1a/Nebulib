require('../plugin/nebulib-i18n').set('zh');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const g = require('../plugin/nebulib-graph');

const generalPreset = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'presets', 'general-academic', 'taxonomy.v1.json'), 'utf8')
);

test('general-academic preset drives layout, labels, colours and constellations end-to-end', () => {
  const notes = [
    { id: 'p1', year: 2024, classification: { schema_version: 4, clusters: ['THEORY'], disposition: 'assigned', source_sha256: 'h1', reviewed: { primary_reason: 'theory model', confidence: 'confirmed' }, facets: { research_method: [{ value: '理论分析' }] } }, state: { memos: [] } },
    { id: 'p2', year: 2022, classification: { schema_version: 4, clusters: ['THEORY', 'METHOD'], disposition: 'assigned', source_sha256: 'h2', reviewed: { primary_reason: 'theory + method', confidence: 'provisional' } }, state: { memos: [] } },
    { id: 'p3', year: 2020, classification: { schema_version: 4, clusters: [], disposition: 'common', source_sha256: 'h3', reviewed: { primary_reason: 'foundational textbook' } }, state: { memos: [] } },
    { id: 'p4', year: 2025, classification: { schema_version: 4, clusters: [], disposition: 'needs_source_check', source_sha256: 'h4', reviewed: { primary_reason: 'pending review' } }, state: { memos: [] } }
  ];

  const scene = g.layout(notes, null, generalPreset);
  const theoryCenter = scene.centers.find(c => c.key === 'THEORY');
  const methodCenter = scene.centers.find(c => c.key === 'METHOD');
  const pendingCenter = scene.centers.find(c => c.visualOnly);

  assert.equal(theoryCenter.label, '理论与机制');
  assert.equal(theoryCenter.color, '#65c9ff');
  assert.equal(methodCenter.label, '方法与工具');
  assert.equal(methodCenter.color, '#79d7ad');
  assert.equal(pendingCenter.label, '待核 · 未定归属');
  assert.equal(g.displayValue('clusters', 'THEORY', generalPreset), '理论与机制');
  assert.equal(g.displayValue('disposition', 'assigned', generalPreset), '已归属星团');
  assert.equal(g.displayValue('confidence', 'confirmed', generalPreset), '证据已核实');

  const labels = g.buildFilterLabels(generalPreset);
  assert.equal(labels.research_method, '研究方法');
  assert.ok(g.matchesTags(notes[0], [{ field: 'research_method', value: '理论分析' }], generalPreset));

  const catalog = {
    schema_version: 1,
    branches: [{
      id: 'THEORY.models',
      parent: 'THEORY',
      label: 'Analytical Models',
      definition: 'Closed-form models',
      include: 'include',
      exclude: 'exclude',
      members: [{
        id: 'p1',
        source_sha256: 'h1',
        role: 'contribution',
        evidence_verified: true,
        evidence: { source: 'literature/p1.md', quote: 'theory model' }
      }]
    }]
  };
  const cScene = g.constellationScene(scene, catalog, generalPreset);
  assert.equal(cScene.groups.length, 1);
  assert.deepEqual(cScene.groups[0].members, ['p1']);
});

test('generic paired_facets engine prevents cross-product matches and respects stale flags', () => {
  const tax = {
    schema_version: 1,
    clusters: [{ code: 'A', label: 'Cluster A', color: '#65c9ff' }],
    custom_facets: [{
      key: 'protocol_link',
      label: 'Protocol Link',
      kind: 'paired',
      subfields: [
        { key: 'type', label: 'Type', multi: false },
        { key: 'roles', label: 'Roles', multi: true }
      ],
      pair_label: 'Type—Role',
      context_field: 'context'
    }]
  };

  const labels = g.buildFilterLabels(tax);
  assert.equal(labels.protocol_link_pair, 'Type—Role');
  assert.equal(labels.protocol_link_type, 'Type');
  assert.equal(labels.protocol_link_roles, 'Roles');
  assert.equal(labels.protocol_link_context, 'Protocol Link情境');

  const n = {
    id: 'n1',
    classification: {
      schema_version: 4,
      clusters: ['A'],
      disposition: 'assigned',
      reviewed: {
        paired_facets: {
          protocol_link: [
            { type: 'Alpha', roles: ['Setup'], context: 'study_report' },
            { type: 'Beta', roles: ['Validation'], context: 'study_report' }
          ]
        }
      }
    },
    state: {}
  };

  assert.equal(g.matchesTags(n, [{ field: 'protocol_link_type', value: 'Beta' }, { field: 'protocol_link_roles', value: 'Validation' }], tax), true);
  assert.equal(g.matchesTags(n, [{ field: 'protocol_link_type', value: 'Beta' }, { field: 'protocol_link_roles', value: 'Setup' }], tax), false);
  n.classification.stale = true;
  assert.equal(g.matchesTags(n, [{ field: 'protocol_link_type', value: 'Beta' }], tax), false);
});

test('anti-hardcoding & zero-atlas gate: public plugin, presets, manifest, README and workflows contain zero atlas or domain strings', () => {
  const forbidden = /atlas|\b[A-Z]:[\\\/]|\/Users\/(?!0\/)|\/home\//i;
  const walk = dir => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else out.push(full);
    }
    return out;
  };
  const files = [
    ...walk(path.join(__dirname, '..', 'plugin')),
    ...walk(path.join(__dirname, '..', 'presets')),
    ...walk(path.join(__dirname, '..', 'variants')).filter(f=>/\.(md|py)$/.test(f)),
    ...walk(path.join(__dirname, '..', 'skills')).filter(f=>/\.(md|py|yaml|txt|json)$/.test(f)),
    path.join(__dirname, '..', 'docs', 'guide.md'),
    ...walk(path.join(__dirname, '..', '.github', 'workflows')),
    path.join(__dirname, '..', 'manifest.json'),
    path.join(__dirname, '..', 'README.md'),
  ];
  assert.ok(files.length >= 10);
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    // The literal API root precedes a runtime user ID. Keep local /Users/ paths blocked.
    const checked = file.endsWith('zotero_check.py')
      ? content.replace('"https://api.zotero.org/users/"', '""') : content;
    const match = checked.match(forbidden);
    assert.equal(match, null, `Forbidden string "${match?.[0]}" found in ${file}`);
  }
});
