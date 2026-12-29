import type { Notice } from '../hooks/useNotices';
import type { ParsedMap } from './parseMap';

type Message = Omit<Notice, 'id'> & { id?: string };

const countProblems = (problems: string[]) =>
  problems.length === 1 ? '1 problema' : `${problems.length} problemas`;

export function describeImport(result: ParsedMap): Message {
  if (!result.ok) {
    return { tone: 'error', text: 'Este ficheiro não é um mapa do Mind Flow. Nada foi alterado.' };
  }
  const { map, problems } = result;
  if (problems.length === 0) return { tone: 'info', text: `Mapa «${map.name}» importado.`, isBrief: true };
  return {
    tone: 'info',
    text: `O mapa «${map.name}» tinha ${countProblems(problems)} e foi reparado.`,
    details: problems,
  };
}
