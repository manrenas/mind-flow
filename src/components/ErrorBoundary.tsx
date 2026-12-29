import React from 'react';
import { AVOID_MAP_KEY, TAB_MAP_KEY } from '../hooks/useMaps';
import { downloadFile } from '../utils/export';
import { KEY_PREFIX, openStorage } from '../utils/mapStore';
import { LEGACY_KEY } from '../utils/migration';
import FullScreenMessage from './FullScreenMessage';

/** Everything the app has stored, key by key and as it is, without trying to understand it. */
function downloadAllData() {
  const { storage } = openStorage();
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)!);
  const data = Object.fromEntries(
    keys.filter(key => key === LEGACY_KEY || key.startsWith(KEY_PREFIX)).map(key => [key, storage.getItem(key)])
  );
  downloadFile(JSON.stringify(data, null, 2), 'mind_flow_dados.json', 'application/json');
}

function openAnotherMap() {
  try {
    sessionStorage.setItem(AVOID_MAP_KEY, sessionStorage.getItem(TAB_MAP_KEY) ?? '');
  } catch {
    // Without storage, reloading already starts with another map
  }
  window.location.reload();
}

/** An error while drawing would leave a blank page, and no way to reach the maps. */
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <FullScreenMessage
        title="Algo correu mal"
        actions={[
          { label: 'Descarregar todos os dados', onClick: downloadAllData },
          { label: 'Abrir outro mapa', onClick: openAnotherMap },
          { label: 'Recarregar', onClick: () => window.location.reload() },
        ]}
      >
        <p>A app não conseguiu continuar. Os teus mapas continuam guardados neste navegador.</p>
        <p>Por segurança, descarrega os dados antes de tentares de novo.</p>
      </FullScreenMessage>
    );
  }
}
