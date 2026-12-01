import { layoutAttributes } from './view-layout.js';
import { diagramModel, diagramLayout, diagramDrawing } from './journey-diagram.js';
import { esc } from './ui-kit.js';

/** Échelle du dessin dans la carte de simulation ; le recentrage de app.js s'en sert aussi. */
export const SIMULATION_MAP_SCALE = 0.72;

/**
 * Ce que la simulation a parcouru, reporté sur le diagramme de la vue Administration : mêmes
 * cartes, mêmes liens, même placement. Les blocs lus dans l'ordre de l'appel (données de contexte,
 * enregistrement, traitements propres à l'organisation) sont traversés avec la suite qui les porte.
 */
export function simulationMapState(session, { contextData = null } = {}) {
  const flow = session.flow,
    indexOf = new Map((flow.nodes || []).map((node, index) => [node.id, index])),
    shows = (model, id) =>
      !indexOf.has(id) ||
      model.nodes.some(
        (card) => card.index === indexOf.get(id) || card.mergedIndex === indexOf.get(id),
      );
  // Le dessin par défaut est celui de la vue « Parcours ». Une étape atteinte hors de ce dessin
  // (un menu d'attente, par exemple) fait passer à « Toutes les liaisons », pour rester visible.
  const stood = [...session.trail.map((step) => step.nodeId), session.nodeId],
    main = diagramModel(flow, { contextData }),
    layout = diagramLayout(flow, {
      allLinks: stood.some((id) => !shows(main, id)),
      contextData,
    });
  const taken = new Set(session.trail.filter((step) => !step.override).map((step) => step.routeId)),
    travelled = (routes) => routes.some((route) => taken.has(route.id) || taken.has(route.hostId)),
    links = new Set(layout.edges.filter((link) => travelled(link.routes)).map((link) => link.id)),
    exits = new Set(
      layout.nodes.flatMap((card) =>
        card.exits.filter((exit) => travelled(exit.routes)).map((exit) => exit.id),
      ),
    ),
    visited = new Set();
  for (const link of layout.edges)
    if (links.has(link.id)) {
      visited.add(link.from);
      visited.add(link.to);
    }
  const cardsOf = (id) =>
    layout.nodes.filter(
      (card) => card.index === indexOf.get(id) || card.mergedIndex === indexOf.get(id),
    );
  for (const step of session.trail) for (const card of cardsOf(step.nodeId)) visited.add(card.id);
  // Un bloc répété sur plusieurs suites : la carte courante est celle que l'appel a atteinte.
  const here = cardsOf(session.nodeId),
    current = (here.find((card) => visited.has(card.id)) || here[0])?.id || '';
  return { layout, current, visited, links, exits };
}

export function simulationMap(
  session,
  // `summary` : HTML déjà échappé par l'appelant, affiché à la place du nom du parcours.
  // `fit` : la fenêtre ne dépasse pas la hauteur du parcours (18 px réservés à l'ascenseur horizontal).
  // `contextData` : données de contexte du parcours, pour l'aperçu de leur bloc.
  {
    namespace = 'simulation',
    title = 'Le parcours en direct',
    summary = '',
    fit = false,
    contextData = null,
  } = {},
) {
  const prefix = namespace.replace(/[^a-zA-Z0-9_-]/g, ''),
    { layout, current, visited, links, exits } = simulationMapState(session, { contextData }),
    scale = SIMULATION_MAP_SCALE,
    ended = session.status === 'complete';
  const drawing = layout.error
    ? `<div class="canvas-status failed" role="alert"><strong>Le diagramme n’a pas pu être tracé.</strong><span>${esc(layout.error)}</span><button type="button" class="btn secondary small" data-action="diagram-retry">Réessayer</button></div>`
    : !layout.ready
      ? '<p class="canvas-status" role="status">Mise en page du diagramme…</p>'
      : `<div class="simulation-map-space" ${layoutAttributes({ width: layout.width * scale, height: layout.height * scale })}><div class="simulation-map-surface" ${layoutAttributes({ width: layout.width, height: layout.height, scale })}>${diagramDrawing(
          layout,
          {
            arrow: prefix + '-arrow',
            linkState: (link) => (links.has(link.id) ? 'travelled' : ''),
            card: (card) => ({
              interactive: false,
              state: card.id === current ? 'current' : visited.has(card.id) ? 'visited' : '',
              stateLabel:
                card.id === current
                  ? ended
                    ? 'Dernière étape'
                    : 'Étape courante'
                  : visited.has(card.id)
                    ? 'Déjà parcourue'
                    : '',
              exitState: (exit) => (exits.has(exit.id) ? 'travelled' : ''),
            }),
          },
        )}</div></div>`;
  return `<section class="simulation-map-panel"><header><div><strong>${esc(title)}</strong><p><span class="map-dot current"></span>Étape courante <span class="map-dot visited"></span>Déjà parcourue</p></div>${summary || `<span>${esc(session.flow.name || session.flow.key)}</span>`}</header><div class="simulation-map-viewport" role="region" aria-label="Parcours de la simulation" tabindex="0" ${fit && layout.ready ? layoutAttributes({ maxHeight: Math.ceil(layout.height * scale) + 18 }) : ''}>${drawing}</div></section>`;
}
