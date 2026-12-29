import React, { useState } from 'react';
import { ChevronDown, RotateCcw, Trash } from 'lucide-react';
import { daysLeft, DeletedMap } from '../utils/mapStore';

interface DeletedMapsProps {
  deleted: DeletedMap[];
  onRestore: (mapId: string) => void;
  /** Erases them for good. It is only called after a confirmation */
  onErase: (mapIds: string[]) => void;
}

const action =
  'h-8 px-2 flex items-center gap-1.5 rounded-lg text-xs font-semibold hover:bg-accent cursor-pointer';

function Confirmation({ question, onConfirm, onCancel }: { question: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div role="alertdialog" aria-label={question} className="mt-2 rounded-lg bg-scrim p-2.5">
      <p className="text-xs text-ink">
        {question} <span className="font-semibold">Não dá para recuperar.</span>
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <button type="button" onClick={onConfirm} className={`${action} bg-accent text-on-accent hover:bg-accent`}>
          Sim, eliminar
        </button>
        <button type="button" onClick={onCancel} autoFocus className={`${action} text-ink`}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

/** The maps that were deleted, for as long as they can still be recovered. */
export default function DeletedMaps({ deleted, onRestore, onErase }: DeletedMapsProps) {
  const [isOpen, setIsOpen] = useState(false);
  /** What is waiting for a confirmation: exactly the maps that the user was seeing */
  const [asking, setAsking] = useState<{ ids: string[]; isAll: boolean } | null>(null);

  const confirm = () => {
    onErase(asking!.ids);
    setAsking(null);
  };

  return (
    <section className="pt-4 px-3" aria-label="Eliminados">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full h-8 flex items-center justify-between text-xs font-semibold text-ink hover:text-on-accent cursor-pointer"
      >
        Eliminados ({deleted.length})
        <ChevronDown size={16} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <p className="text-xs text-muted mt-0.5 mb-2">Ficam aqui 30 dias, e depois desaparecem.</p>
          <ul className="space-y-2">
            {deleted.map(({ id, name, deletedAt }) => {
              const days = daysLeft(deletedAt);
              return (
                <li key={id} className="rounded-xl bg-accent p-3">
                  <p className="text-sm font-semibold leading-tight truncate">{name}</p>
                  <p className="text-xs text-muted mt-0.5">{days === 1 ? 'falta 1 dia' : `faltam ${days} dias`}</p>
                  <div className="mt-1 -ml-2 flex flex-wrap">
                    <button
                      type="button"
                      onClick={() => onRestore(id)}
                      aria-label={`Recuperar ${name}`}
                      className={`${action} text-ink`}
                    >
                      <RotateCcw size={13} />
                      Recuperar
                    </button>
                    <button
                      type="button"
                      onClick={() => setAsking({ ids: [id], isAll: false })}
                      aria-label={`Eliminar definitivamente ${name}`}
                      className={`${action} text-ink`}
                    >
                      <Trash size={13} />
                      Eliminar definitivamente
                    </button>
                  </div>
                  {asking && !asking.isAll && asking.ids[0] === id && (
                    <Confirmation question={`Eliminar definitivamente «${name}»?`} onConfirm={confirm} onCancel={() => setAsking(null)} />
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => setAsking({ ids: deleted.map(d => d.id), isAll: true })}
            className={`${action} mt-2 text-ink`}
          >
            <Trash size={13} />
            Esvaziar
          </button>
          {asking?.isAll && (
            <Confirmation
              question={asking.ids.length === 1 ? 'Eliminar definitivamente 1 mapa?' : `Eliminar definitivamente ${asking.ids.length} mapas?`}
              onConfirm={confirm}
              onCancel={() => setAsking(null)}
            />
          )}
        </>
      )}
    </section>
  );
}
