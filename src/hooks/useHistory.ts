import { useRef, useState } from 'react';
import { MindMap } from '../types';

/** How many steps can be undone in each map */
const MAX_STEPS = 50;

/** What undo gives back. The name is not here: it would change without the user noticing. */
export type MapContent = Pick<MindMap, 'nodes' | 'lineType'>;

const toContent = ({ nodes, lineType }: MapContent): MapContent => ({ nodes, lineType });

interface MapHistory {
  entries: MapContent[];
  index: number;
}

/**
 * Undo/redo, separate for each map and only in memory. It keeps and gives back the very same
 * lists of topics, never copies: `editTopic` recognises them. The caller applies what it gets.
 */
export function useHistory() {
  const [histories, setHistories] = useState<ReadonlyMap<string, MapHistory>>(new Map());
  // Ahead of the state: several changes may be recorded before the next render
  const historiesRef = useRef(histories);
  /** The drag, slider or text that is still changing: all of it is one step */
  const openRef = useRef<string | null>(null);

  const update = (mapId: string, history: MapHistory | null) => {
    const next = new Map(historiesRef.current);
    if (history) next.set(mapId, history);
    else next.delete(mapId);
    historiesRef.current = next;
    setHistories(next);
  };

  /** Changes in a row with the same `interaction` are a single step, until `endInteraction`. */
  const record = (mapId: string, before: MapContent, after: MapContent, interaction?: string) => {
    const { entries, index } = historiesRef.current.get(mapId) ?? { entries: [toContent(before)], index: 0 };
    const key = interaction ? `${mapId}/${interaction}` : null;
    const isSameStep = key !== null && key === openRef.current;
    openRef.current = key;

    const next = [...entries.slice(0, isSameStep ? index : index + 1), toContent(after)].slice(-MAX_STEPS - 1);
    update(mapId, { entries: next, index: next.length - 1 });
  };

  const endInteraction = () => {
    openRef.current = null;
  };

  const move = (mapId: string, by: 1 | -1): MapContent | null => {
    endInteraction();
    const history = historiesRef.current.get(mapId);
    const content = history?.entries[history.index + by];
    if (!history || !content) return null;
    update(mapId, { ...history, index: history.index + by });
    return content;
  };

  /** Forgets the step that is still open, as if it had never begun. Returns what there was before it. */
  const abandon = (mapId: string, interaction: string): MapContent | null => {
    if (openRef.current !== `${mapId}/${interaction}`) return null;
    endInteraction();
    const { entries, index } = historiesRef.current.get(mapId)!;
    update(mapId, { entries: entries.slice(0, index), index: index - 1 });
    return entries[index - 1];
  };

  const canMove = (mapId: string, by: 1 | -1) => {
    const history = histories.get(mapId);
    return !!history?.entries[history.index + by];
  };

  return { record, endInteraction, abandon, move, canMove, forget: (mapId: string) => update(mapId, null) };
}
