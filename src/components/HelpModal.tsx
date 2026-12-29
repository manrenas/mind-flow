import React from 'react';
import { HelpCircle, X } from 'lucide-react';

const Key = ({ children }: { children: React.ReactNode }) => (
  <kbd className="bg-slate-100 border border-slate-300 px-1 rounded text-xs font-mono">{children}</kbd>
);

const Topic = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section>
    <h4 className="font-bold text-sm mb-1 text-indigo-700">{title}</h4>
    {children}
  </section>
);

export default function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div 
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" 
        onClick={onClose}
      />
      <div className="bg-white rounded-3xl w-full max-w-md max-h-[calc(100dvh-2rem)] flex flex-col shadow-2xl overflow-hidden relative z-10 border border-slate-200 animate-scale-up">
        
        <div className="shrink-0 px-6 py-5 lying:py-2 border-b border-slate-100 flex justify-between items-center bg-indigo-50/50">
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

        <div className="p-6 space-y-5 text-sm text-slate-600 leading-relaxed overflow-y-auto">
          <Topic title="Mover e ampliar">
            <p>
              Arrasta o fundo para mover o mapa, ou usa a roda do rato ou dois dedos no trackpad. Para ampliar, usa <Key>Ctrl/Cmd</Key> com a roda, ou afasta dois dedos. O botão <strong>Ajustar</strong> mostra o mapa inteiro.
            </p>
          </Topic>

          <Topic title="Criar e editar">
            <ul className="list-disc pl-5 space-y-1">
              <li>Toca num tópico para o selecionar. Aparece um menu para adicionar, editar, mudar o estilo ou eliminar.</li>
              <li>Toca duas vezes num tópico para mudar o texto.</li>
              <li>No telemóvel, <strong>Adicionar</strong>, na barra de baixo, junta um tópico ao que está selecionado, ou ao principal se não houver nenhum.</li>
            </ul>
          </Topic>

          <Topic title="Mudar o estilo">
            <p>
              No menu do tópico, a <strong>paleta</strong> abre o painel com o formato, as cores e a linha. No computador fica à direita do mapa; no telemóvel, por baixo.
            </p>
          </Topic>

          <Topic title="Atalhos de teclado">
            <ul className="list-disc pl-5 space-y-1">
              <li><Key>Ctrl/Cmd+Z</Key> desfazer · <Key>Ctrl/Cmd+Y</Key> refazer</li>
              <li><Key>Tab</Key> adicionar um tópico ao selecionado</li>
              <li><Key>Delete</Key> eliminar o tópico · <Key>Esc</Key> fechar ou tirar a seleção</li>
            </ul>
          </Topic>

          <Topic title="Guardar e exportar">
            <p>
              Os mapas ficam guardados neste navegador. Para os teres noutro sítio, usa <strong>Exportar</strong>: imagem (PNG), vetor (SVG) ou cópia (JSON), que podes voltar a importar. No telemóvel está no menu <strong>⋯</strong>.
            </p>
          </Topic>
        </div>

        <div className="shrink-0 px-6 py-4 lying:py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            Desenvolvido por <span className="font-semibold text-slate-600">Renato Rocha</span>
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
