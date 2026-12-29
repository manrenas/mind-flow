import type { MindMap } from '../types';
import type { Notice } from '../hooks/useNotices';
import { downloadOriginal } from './export';
import type { Damage, Original } from './mapStore';
import type { ParsedMap } from './parseMap';

type Message = Omit<Notice, 'id'> & { id?: string };

const countProblems = (problems: string[]) =>
  problems.length === 1 ? '1 problema' : `${problems.length} problemas`;

const download = (original: Original) => ({
  label: 'Descarregar original',
  onClick: () => downloadOriginal(original),
});

const describeRepair = (original: Original, isKept: boolean): Message => ({
  tone: 'info',
  text:
    `O mapa «${original.name}» tinha ${countProblems(original.problems)} e foi reparado. ` +
    (isKept
      ? 'Guardámos o original.'
      : 'Não há espaço para guardar o original, por isso o mapa abre só para leitura.'),
  details: original.problems,
  actions: [download(original)],
});

export function describeImport(result: ParsedMap, original?: Original): Message {
  if (!result.ok) {
    return { tone: 'error', text: 'Este ficheiro não é um mapa do Mind Flow. Nada foi alterado.' };
  }
  const { map, problems } = result;
  if (problems.length === 0) return { tone: 'info', text: `Mapa «${map.name}» importado.`, seconds: 5 };
  if (original) return describeRepair(original, true);
  return {
    tone: 'info',
    text: `O mapa «${map.name}» tinha ${countProblems(problems)} e foi reparado. Conserva o ficheiro original.`,
    details: problems,
  };
}

/** One notice for each kind of damage: a dozen damaged maps must not cover the screen. */
export function describeDamage(damaged: Damage[]): Message[] {
  const messages: Message[] = [];
  const toDetails = (maps: Damage[]) => maps.map(d => `${d.name}: ${d.problems.join('; ')}`);

  const rejected = damaged.filter(d => d.kind === 'rejected');
  if (rejected.length === 1) {
    messages.push({
      tone: 'error',
      text: `Não foi possível abrir o mapa «${rejected[0].name}». O original está guardado e podes descarregá-lo.`,
      details: rejected[0].problems,
      actions: [download(rejected[0])],
    });
  } else if (rejected.length > 1) {
    messages.push({
      tone: 'error',
      text: `Não foi possível abrir ${rejected.length} mapas. Os originais estão guardados, no fim da lista de mapas.`,
      details: toDetails(rejected),
    });
  }

  const unkept = damaged.filter(d => d.kind === 'repaired' && !d.createdAt);
  unkept.forEach(d => messages.push(describeRepair(d, false)));

  const repaired = damaged.filter(d => d.kind === 'repaired' && d.createdAt);
  if (repaired.length === 1) messages.push(describeRepair(repaired[0], true));
  else if (repaired.length > 1) {
    messages.push({
      tone: 'info',
      text: `${repaired.length} mapas tinham problemas e foram reparados. Os originais estão guardados, no fim da lista de mapas.`,
      details: toDetails(repaired),
    });
  }
  return messages;
}

export const describeBlockedStorage = (): Message => ({
  tone: 'error',
  text: 'Este navegador não deixa a app guardar dados: nada do que fizeres aqui fica guardado. Antes de fechar a página, exporta o mapa.',
});

export const describeNewerMaps = (count: number): Message => ({
  tone: 'error',
  text:
    count === 1
      ? 'Há 1 mapa gravado por uma versão mais recente da app. Não foi aberto nem alterado. Recarrega a página para atualizar.'
      : `Há ${count} mapas gravados por uma versão mais recente da app. Não foram abertos nem alterados. Recarrega a página para atualizar.`,
});

export const describeLegacyChanges = (copies: MindMap[]): Message => {
  const names = copies.map(c => `«${c.name.replace(/ \(versão anterior\)$/, '')}»`);
  return {
    id: 'versao-antiga',
    tone: 'info',
    text:
      names.length === 1
        ? `O mapa ${names[0]} mudou numa versão antiga da app, aberta noutro separador. Juntámos essa versão como cópia, com «(versão anterior)» no nome.`
        : `${names.length} mapas mudaram numa versão antiga da app, aberta noutro separador. Juntámos essas versões como cópias, com «(versão anterior)» no nome.`,
    details: names.length === 1 ? undefined : names,
  };
};

export const describeNoSpaceForChanges = (): Message => ({
  id: 'versao-antiga',
  tone: 'error',
  text: 'Há alterações feitas numa versão antiga da app que não cabem no armazenamento do navegador. Continuam guardadas lá, e a app volta a tentar da próxima vez.',
});

export const describeReadOnly = (): Message => ({
  id: 'so-leitura',
  tone: 'error',
  text: 'Este mapa está aberto só para leitura, porque não há espaço para guardar o original estragado. Descarrega-o na lista de mapas.',
});

export const DELETED_ID = 'mapa-eliminado';

export const describeDeleted = (name: string, isKept: boolean, onUndo: () => void): Message => ({
  id: DELETED_ID,
  tone: 'info',
  text: isKept
    ? `Mapa «${name}» eliminado. Fica 30 dias em «Eliminados», no fim da lista de mapas.`
    : `Mapa «${name}» eliminado. Não coube em «Eliminados»: só o podes recuperar agora.`,
  actions: [{ label: 'Anular', onClick: onUndo }],
  seconds: isKept ? 10 : undefined,
});

export const describeRestored = (name: string): Message => ({
  tone: 'info',
  text: `Mapa «${name}» recuperado. Está no início da lista.`,
  seconds: 5,
});

export const describeDeleteError = (name: string): Message => ({
  id: DELETED_ID,
  tone: 'error',
  text: `Não foi possível eliminar o mapa «${name}». Continua na lista.`,
});

export const SAVE_ERROR_ID = 'gravacao';

export const describeSaveError = (onDownload: () => void) => ({
  id: SAVE_ERROR_ID,
  tone: 'error' as const,
  text: 'Não foi possível guardar as últimas alterações: o armazenamento do navegador está cheio. Descarrega o mapa para não as perderes.',
  actions: [{ label: 'Descarregar mapa', onClick: onDownload }],
});
