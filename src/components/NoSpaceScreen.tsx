import React from 'react';
import { downloadFile } from '../utils/export';
import { LEGACY_KEY } from '../utils/migration';
import FullScreenMessage from './FullScreenMessage';

/** There is no room to copy the maps to the new format. Editing would mean losing the work. */
export default function NoSpaceScreen() {
  return (
    <FullScreenMessage
      title="Não há espaço para abrir os teus mapas"
      actions={[
        {
          label: 'Descarregar todos os mapas',
          onClick: () => downloadFile(localStorage.getItem(LEGACY_KEY) ?? '[]', 'mind_flow_mapas.json', 'application/json'),
        },
        { label: 'Tentar de novo', onClick: () => window.location.reload() },
      ]}
    >
      <p>Os teus mapas estão intactos. Esta versão da app precisa de os copiar para um formato novo, e o armazenamento do navegador está cheio.</p>
      <p>Descarrega-os já, para teres uma cópia. Enquanto não houver espaço não dá para editar, para não perderes trabalho.</p>
    </FullScreenMessage>
  );
}
