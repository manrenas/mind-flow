import React from 'react';
import { mainButton } from './controls';
import Modal from './Modal';

const Key = ({ children }: { children: React.ReactNode }) => (
  <kbd className="bg-soft px-1 rounded text-xs font-mono">{children}</kbd>
);

const Topic = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section>
    <h4 className="font-bold text-sm mb-1">{title}</h4>
    {children}
  </section>
);

export default function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Como usar o Mind Flow 🧠"
      onClose={onClose}
      footer={
        <>
          <span className="flex-1 text-xs text-muted">
            Desenvolvido por <span className="font-semibold">Renato Rocha</span>
          </span>
          <button type="button" onClick={onClose} className={mainButton}>
            Entendido
          </button>
        </>
      }
    >
      <div className="space-y-5 text-sm leading-relaxed">
        <Topic title="Mover e ampliar">
          <p>
            Arrasta o fundo para mover o mapa, ou usa a roda do rato ou dois dedos no trackpad. Para ampliar, usa <Key>Ctrl/Cmd</Key> com a roda, ou afasta dois dedos. O botão <strong>Ajustar</strong> mostra o mapa inteiro.
          </p>
        </Topic>

        <Topic title="Criar e editar">
          <ul className="list-disc pl-5 space-y-1">
            <li>Toca num tópico para o selecionar. Aparece um menu para adicionar, editar, mudar o estilo ou eliminar.</li>
            <li>Toca duas vezes num tópico para mudar o texto. <Key>Enter</Key> confirma e <Key>Shift+Enter</Key> muda de linha.</li>
            <li>Arrasta um tópico para o mover com todo o ramo. Com <Key>Alt</Key>, move-se só ele.</li>
            <li><strong>Adicionar</strong>, na barra de baixo, junta um tópico ao que está selecionado, ou ao principal se não houver nenhum.</li>
          </ul>
        </Topic>

        <Topic title="Mudar o estilo">
          <p>
            No menu do tópico, o <strong>círculo com a cor</strong> abre o painel do estilo: cor, texto, forma e linha. No computador fica à direita do mapa; no telemóvel, por baixo.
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
    </Modal>
  );
}
