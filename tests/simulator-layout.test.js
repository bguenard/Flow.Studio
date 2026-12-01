import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVoiceInventory } from '../src/data-source.js';
import { demoSnapshot } from '../src/demo-snapshot.js';
import { startSimulation, advanceSimulation, simulationStep } from '../src/call-simulator.js';
import { simulatorView } from '../src/simulator-view.js';
import { simulationMap } from '../src/simulation-map.js';
import { journeyDiagram, prepareDiagram } from '../src/journey-diagram.js';

const session = () => startSimulation(buildVoiceInventory(demoSnapshot).flows[0]);

test('the call studio reads left to right: phone, live journey, then the choices', () => {
  const html = simulatorView(session());
  const phone = html.indexOf('class="simulation-phone"'),
    map = html.indexOf('class="simulation-map-panel"'),
    workbench = html.indexOf('class="simulation-workbench"');
  assert.ok(phone > 0 && map > phone && workbench > map, `${phone} ${map} ${workbench}`);
});

test('the call studio header carries the journey, its number and the simulated version', () => {
  const s = session(),
    html = simulatorView(s),
    head = html.slice(0, html.indexOf('id="simulation-stage"'));
  assert.match(head, /<h1>Studio d’appel<\/h1>/);
  assert.match(head, /Version Genesys/);
  assert.match(head, /Mes modifications/);
  assert.match(head, /Retour au parcours/);
  assert.match(head, /Présenter/);
  assert.ok(head.includes(s.flow.dnis), 'numéro du parcours absent de l’en-tête');
  assert.doesNotMatch(html, /simulator-hero/);
  assert.match(html, /aucun appel réel n’est émis/);
});

test('the journey progress sits in the map header and agrees in number', () => {
  const html = simulatorView(session()),
    header = html.slice(
      html.indexOf('class="simulation-map-panel"'),
      html.indexOf('class="simulation-map-viewport"'),
    );
  assert.match(header, /class="simulation-stats"/);
  assert.match(header, /<b>1<\/b> \/ \d+ étapes? explorées?/);
  assert.match(header, /<b>0<\/b> destination à vérifier/);
  assert.match(header, /<b>\d+<\/b> liens? dynamiques?/);
  assert.doesNotMatch(html, /class="simulation-metrics"/);
});

test('the shared journey map still names its journey when no summary is given', () => {
  const s = session(),
    html = simulationMap(s);
  assert.doesNotMatch(html, /simulation-stats/);
  assert.match(html, /<header>.*<span>[^<]+<\/span><\/header>/s);
});

test('the call studio map never grows taller than its journey; shared maps keep their own height', async () => {
  const s = session();
  await prepareDiagram(s.flow);
  assert.match(
    simulatorView(s),
    /class="simulation-map-viewport"[^>]*data-layout="\{&quot;maxHeight&quot;:\d+\}"/,
  );
  assert.doesNotMatch(simulationMap(s), /class="simulation-map-viewport"[^>]*data-layout/);
});

test('the simulation draws the journey exactly as the Administration view does', async () => {
  const s = session();
  await prepareDiagram(s.flow);
  const cards = (html) =>
      [...html.matchAll(/data-card="([^"]+)" data-layout="([^"]+)"/g)].map(
        (m) => m[1] + ' ' + m[2],
      ),
    links = (html) => [...html.matchAll(/class="canvas-edge-line" d="([^"]+)"/g)].map((m) => m[1]),
    titles = (html) => [...html.matchAll(/<strong title="([^"]+)"/g)].map((m) => m[1]),
    admin = journeyDiagram(s.flow),
    simulation = simulationMap(s);
  assert.ok(cards(admin).length > 3, 'le parcours de démonstration est trop court pour cet essai');
  assert.deepEqual(cards(simulation), cards(admin));
  assert.deepEqual(links(simulation).sort(), links(admin).sort());
  assert.deepEqual(titles(simulation), titles(admin));
  // La carte de la simulation se lit, elle ne s'édite pas.
  assert.doesNotMatch(simulation, /data-action="select-node"/);
  assert.doesNotMatch(simulation, /<button/);
});

test('blocks read in the order of the call are part of the simulated path', async () => {
  const flow = {
    id: 'entry',
    nodes: [
      {
        id: 'entry',
        type: 'inboundcall',
        key: 'entry',
        row: { DESCRIPTION: 'Accueil', SUBROUTINES_LIST: 'init_context;bot_qualification' },
      },
      { id: 'menu', type: 'menu', key: 'menu', row: { MENU_AUDIO: 'pr:Choix' } },
    ],
    edges: [
      {
        from: 'entry',
        to: 'menu',
        branch: 'NEXT',
        field: 'NEXT_TARGET_TYPE',
        resolved: true,
      },
      { from: 'menu', branch: 'OPTION1', type: 'disconnect', terminal: true, resolved: true },
    ],
  };
  let s = startSimulation(flow);
  await prepareDiagram(s.flow);
  let html = simulationMap(s);
  assert.match(html, /bot_qualification/, 'le traitement spécifique doit être dessiné');
  // « init_context » est un traitement d'amorçage : jamais dessiné, où qu'il soit appelé.
  assert.doesNotMatch(html, /init_context/);
  assert.equal((html.match(/data-kind="custom"/g) || []).length, 1);
  assert.equal((html.match(/class="canvas-edge travelled"/g) || []).length, 0);
  s = advanceSimulation(s, simulationStep(s).routes[0].id);
  html = simulationMap(s);
  // Entrée → traitement spécifique → menu : les deux liens sont parcourus, le bloc est traversé.
  assert.equal((html.match(/class="canvas-edge travelled"/g) || []).length, 2);
  assert.match(html, /class="diagram-card visited"[^>]*data-card="control:[^"]+"/);
  assert.match(html, /class="diagram-card current"[^>]*data-card="menu"/);
});

test('the map says so while its placement is being computed', () => {
  const other = startSimulation(buildVoiceInventory(demoSnapshot).flows[1]);
  const html = simulationMap(other);
  assert.match(html, /Mise en page du diagramme/);
  assert.match(html, /class="simulation-map-panel"/);
});
