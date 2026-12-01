import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVoiceInventory } from '../src/data-source.js';
import { demoSnapshot } from '../src/demo-snapshot.js';
import { quickEditGroups, businessSteps } from '../src/business-workspace.js';

const flow = buildVoiceInventory(demoSnapshot).flows[0];
const node = (type) => flow.nodes.find((candidate) => candidate.type === type);
const ids = (groups) => groups.map((group) => group.id);

test('from the call thread, a step only offers what its card shows', () => {
  // Ni le nom de l'étape, ni les délais de saisie, ni les destinations : ce que l'appelant entend.
  assert.deepEqual(ids(quickEditGroups(node('menu'))), ['messages']);
  assert.deepEqual(ids(quickEditGroups(node('schedulegroup'))), ['messages', 'calendars']);
  assert.deepEqual(ids(quickEditGroups(node('service'))), ['messages', 'team']);
  assert.deepEqual(ids(quickEditGroups(node('inboundcall'))), ['messages']);
});

test('from a rubric, a step only offers the settings of that rubric', () => {
  assert.deepEqual(ids(quickEditGroups(node('menu'), 'input')), ['input']);
  assert.deepEqual(ids(quickEditGroups(node('service'), 'waiting')), ['music', 'waiting']);
  assert.deepEqual(ids(quickEditGroups(node('service'), 'team')), ['team']);
});

test('a step with nothing to show on its card keeps all its settings reachable', () => {
  const split = {
    id: 'split',
    type: 'ratiodistrib',
    key: 'SPLIT',
    row: { key: 'SPLIT', DESCRIPTION: 'Répartir', RATIO1: 50, RATIO2: 50 },
  };
  assert.deepEqual(ids(quickEditGroups(split)), ['name', 'weights']);
  assert.deepEqual(ids(quickEditGroups(split, 'weights')), ['weights']);
});

test('the card says « Modifier » only when the offered settings can be edited', () => {
  const html = businessSteps(flow);
  const buttons = [...html.matchAll(/aria-label="(Modifier|Consulter) [^"]+"/g)].map((m) => m[1]);
  assert.ok(buttons.length >= 4);
  assert.ok(buttons.every((label) => label === 'Modifier'));
});
