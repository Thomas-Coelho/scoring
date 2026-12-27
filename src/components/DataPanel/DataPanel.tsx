import { useState, type ChangeEvent } from 'react';
import { collectiveCsv, configJson, gameJson, historyCsv, parseConfigJson, playersCsv } from '../../application/export';
import type { GameState } from '../../domain/game/game.types';
import { isBetweenRounds } from '../../domain/game/setup-actions';
import { useGame } from '../../hooks/useGame';
import { Button, ConfirmButton } from '../common/ui';

const MAX_IMPORT_BYTES = 100_000;

const EXPORTS: { label: string; file: string; type: string; build: (state: GameState) => string }[] = [
  { label: 'Statistiques individuelles (CSV)', file: 'joueurs.csv', type: 'text/csv', build: playersCsv },
  { label: 'Statistiques collectives (CSV)', file: 'collectif.csv', type: 'text/csv', build: collectiveCsv },
  { label: 'Historique (CSV)', file: 'historique.csv', type: 'text/csv', build: historyCsv },
  { label: 'Partie complète (JSON)', file: 'partie.json', type: 'application/json', build: (s) => gameJson(s, new Date()) },
  { label: 'Configuration (JSON)', file: 'configuration.json', type: 'application/json', build: (s) => configJson(s.config) },
];

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `chain-scoring-${name}`;
  link.click();
  URL.revokeObjectURL(url);
}

function ConfigImporter() {
  const { state, dispatch } = useGame();
  const [message, setMessage] = useState('');
  const canImport = state.status === 'configuration' || isBetweenRounds(state);

  const onChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES) return setMessage('Fichier trop volumineux pour une configuration.');
      const result = parseConfigJson(await file.text());
      if (!result.ok) return setMessage(result.errors.join(' '));
      if (dispatch({ type: 'UPDATE_CONFIG', config: result.config })) setMessage('Configuration importée.');
    } catch (error) {
      console.error('Import impossible', error);
      setMessage('Le fichier n’a pas pu être lu.');
    } finally {
      input.value = '';
    }
  };

  return (
    <div className="space-y-1">
      <label className="flex flex-wrap items-center gap-2">
        Importer une configuration
        <input type="file" accept=".json,application/json" disabled={!canImport} onChange={onChange} />
      </label>
      {!canImport && <p className="text-sm text-muted">Disponible avant la partie ou entre deux manches.</p>}
      <p role="status" className="text-sm text-gold">
        {message}
      </p>
    </div>
  );
}

export function DataPanel() {
  const { state, dispatch } = useGame();
  const [keepSetup, setKeepSetup] = useState(true);
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h3 className="font-semibold">Exporter</h3>
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map((item) => (
            <Button key={item.file} onClick={() => download(item.file, item.build(state), item.type)}>
              {item.label}
            </Button>
          ))}
        </div>
      </section>
      <ConfigImporter />
      <section className="space-y-2">
        <h3 className="font-semibold">Réinitialiser</h3>
        <ConfirmButton
          tone="bad"
          label="Réinitialiser"
          question="Réinitialiser la partie ?"
          onConfirm={() => dispatch({ type: 'RESET_GAME', keepSetup })}
        >
          <p className="mb-3">Scores, statistiques et historique de la partie en cours seront effacés.</p>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={keepSetup} onChange={(event) => setKeepSetup(event.target.checked)} />
            Conserver les participants et les règles
          </label>
        </ConfirmButton>
      </section>
    </div>
  );
}
