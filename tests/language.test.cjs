const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const locale = require('../plugin/nebulib-i18n');
const graph = require('../plugin/nebulib-graph');
const ui = require('../plugin/nebulib-ui');

test('English is the default and switching preserves paper identity and metrics', () => {
  const journal = Object.freeze({impact: '3.2', cas: '二区', jcr: 'q1'});
  const paper = Object.freeze({clusters: ['XYZ'], title: '中文原文', paper_type: '综述'});
  const keys = graph.groupKeys(paper);
  const shape = graph.stellarType(paper);
  assert.equal(locale.language, 'en');
  assert.equal(graph.buildFacetLabels().clusters, 'Clusters');
  assert.match(ui.readerLinks(paper), /Full text/);
  assert.match(ui.journalInfo(journal), /Impact factor.*3\.2.*Q1.*CAS tier.*>2</);
  locale.set('zh');
  assert.match(graph.buildFacetLabels().clusters, /星团/);
  assert.match(graph.filterLabels.clusters, /星团/);
  assert.match(ui.readerLinks(paper), /全文/);
  assert.match(ui.journalInfo(journal), /影响因子.*3\.2.*Q1.*中科院.*二区/);
  assert.deepEqual(graph.groupKeys(paper), keys);
  assert.deepEqual(graph.stellarType(paper), shape);
  locale.set('en');
  assert.equal(ui.journalInfo({}), '');
});

test('language changes persist only after successful saves', async () => {
  const module = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../plugin/main.js'), 'utf8'), {
    module, Buffer, require: id => id === 'obsidian'
      ? {Plugin: class {}, ItemView: class {}}
      : id.startsWith('./') ? require('../plugin/' + id.slice(2)) : require(id)
  });
  const plugin = new module.exports();
  plugin.settings = {language: 'en', researchTopic: '自定义'};
  plugin.app = {workspace: {getLeavesOfType: () => []}};
  plugin.saveData = async () => { throw Error('disk full'); };
  await assert.rejects(plugin.setLanguage('zh'), /disk full/);
  assert.equal(locale.language, 'en');
  assert.equal(plugin.settings.language, 'en');
  let saved;
  plugin.saveData = async value => { saved = value; };
  await plugin.setLanguage('zh');
  assert.equal(saved.language, 'zh');
  assert.equal(saved.researchTopic, '自定义');
  assert.equal(locale.language, 'zh');
  await plugin.setLanguage('en');
  assert.equal(locale.language, 'en');
});
