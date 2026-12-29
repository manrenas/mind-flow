import React from 'react';
import { HelpCircle, X } from 'lucide-react';

export default function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div 
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" 
        onClick={onClose}
      />
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden relative z-10 border border-slate-200 animate-scale-up">
        
        <div className="px-6 py-5 border-b border-slate-100 flex justify-between items-center bg-indigo-50/50">
          <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
            <HelpCircle size={18} className="text-indigo-600" />
            Como usar o Mind Flow 🧠
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            title="Fechar"
            className="size-9 shrink-0 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm text-slate-600 leading-relaxed max-h-[60vh] overflow-y-auto">
          <div>
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-1.5 text-indigo-600">
              Navegando na Tela
            </h4>
            <p>
              Arrasta o fundo para mover o mapa, ou usa a roda do rato ou dois dedos no trackpad. Para fazer zoom, usa <kbd className="bg-slate-100 border px-1 rounded text-xs font-mono">Ctrl/Cmd</kbd> com a roda, afasta ou junta dois dedos, ou carrega em <strong>+</strong> e <strong>−</strong>. O botão <strong>Ajustar</strong> mostra o mapa inteiro.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-1.5 text-indigo-600">
              Criação e Edição
            </h4>
            <ul className="list-disc pl-5 space-y-1">
              <li>Toque em um balão para selecioná-lo.</li>
              <li>Use o menu flutuante abaixo do balão (<strong>+</strong>, lápis, paleta ou lixo) para criar, editar, estilizar ou apagar.</li>
              <li>Toque duas vezes em qualquer balão para alterar seu texto e escolher emojis.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-1.5 text-indigo-600">
              Customização Completa
            </h4>
            <p>
              No menu do balão, toque na <strong>paleta</strong> para abrir o painel de estilo (formato, cores e linhas). No computador o painel aparece à direita; no telemóvel sobe a partir de baixo.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-1.5 text-indigo-600">
              Atalhos de Teclado
            </h4>
            <ul className="list-disc pl-5 space-y-1">
              <li><kbd className="bg-slate-100 border px-1 rounded text-xs font-mono">Ctrl/Cmd+Z</kbd> desfazer · <kbd className="bg-slate-100 border px-1 rounded text-xs font-mono">Ctrl/Cmd+Y</kbd> refazer</li>
              <li><kbd className="bg-slate-100 border px-1 rounded text-xs font-mono">Tab</kbd> adicionar sub-nó</li>
              <li><kbd className="bg-slate-100 border px-1 rounded text-xs font-mono">Delete</kbd> apagar nó · <kbd className="bg-slate-100 border px-1 rounded text-xs font-mono">Esc</kbd> fechar / desselecionar</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-1.5 text-indigo-600">
              Exportar e Guardar
            </h4>
            <p>
              As tuas criações são guardadas automaticamente no próprio navegador. Usa o botão <strong>Exportar</strong> no topo para descarregar o mapa como imagem (PNG), vetor (SVG) ou ficheiro de backup (JSON).
            </p>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            Desenvolvido por <span className="font-semibold text-slate-600">Renato Rocha</span>
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl"
          >
            Entendido!
          </button>
        </div>
      </div>
    </div>
  );
}
