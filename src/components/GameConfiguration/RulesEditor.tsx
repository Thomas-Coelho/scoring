import { useEffect, useState } from 'react';
import { MAX_LEVELS, validateConfig, type GameConfig } from '../../domain/scoring/scoring-config';
import { useGame } from '../../hooks/useGame';
import { Button } from '../common/ui';

type NumberKey = {
  [K in keyof GameConfig]: GameConfig[K] extends number ? K : never;
}[keyof GameConfig];

const FIELDS: { key: NumberKey; label: string; scale: number }[] = [
  { key: 'initialRoundDurationMs', label: 'Durée initiale (s)', scale: 1_000 },
  { key: 'roundDurationReductionMs', label: 'Réduction par manche (s)', scale: 1_000 },
  { key: 'minimumRoundDurationMs', label: 'Durée minimale (s)', scale: 1_000 },
  { key: 'roundBankCap', label: 'Plafond de manche', scale: 1 },
  { key: 'defaultMultiplier', label: 'Multiplicateur standard', scale: 1 },
  { key: 'finalRoundMultiplier', label: 'Multiplicateur dernière manche', scale: 1 },
];

const RULES = [
  { key: 'autoBankOnMaxChain', label: 'Banque automatique au dernier niveau' },
  { key: 'endRoundOnCapReached', label: 'Arrêt de la manche au plafond' },
] as const;

/** Un champ vide devient `NaN`, que la validation refuse. */
const parse = (text: string, scale: number) => (text === '' ? Number.NaN : Number(text) * scale);
const show = (value: number, scale: number) => (Number.isNaN(value) ? '' : value / scale);

function Ladder({ values, onChange }: { values: number[]; onChange: (values: number[]) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-muted">Échelle des gains</legend>
      {values.map((value, index) => (
        // La position identifie le niveau : l'index est une clé stable ici.
        <div key={index} className="flex items-center gap-2">
          <span className="w-16 text-sm text-muted">Niveau {index + 1}</span>
          <input
            type="number"
            aria-label={`Gain du niveau ${index + 1}`}
            className="w-32"
            value={show(value, 1)}
            onChange={(event) => onChange(values.with(index, parse(event.target.value, 1)))}
          />
          <Button
            aria-label={`Supprimer le niveau ${index + 1}`}
            disabled={values.length <= 1}
            onClick={() => onChange(values.filter((_, i) => i !== index))}
          >
            ✕
          </Button>
        </div>
      ))}
      <Button
        disabled={values.length >= MAX_LEVELS}
        onClick={() => onChange([...values, (values.at(-1) || 0) * 2 || 100])}
      >
        Ajouter un niveau
      </Button>
    </fieldset>
  );
}

export function RulesEditor({ onPendingChange }: { onPendingChange: (isPending: boolean) => void }) {
  const { state, dispatch } = useGame();
  const [draft, setDraft] = useState(state.config);
  const [source, setSource] = useState(state.config);
  // Règles appliquées ou importées : le brouillon les reprend, sans remonter l'éditeur.
  if (source !== state.config) {
    setSource(state.config);
    setDraft(state.config);
  }
  const errors = validateConfig(draft);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(state.config);

  useEffect(() => {
    onPendingChange(isDirty);
  }, [isDirty, onPendingChange]);

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Ladder values={draft.chainValues} onChange={(chainValues) => setDraft({ ...draft, chainValues })} />
      <div className="space-y-2">
        {FIELDS.map(({ key, label, scale }) => (
          <label key={key} className="flex items-center justify-between gap-2">
            {label}
            <input
              type="number"
              className="w-28"
              value={show(draft[key], scale)}
              onChange={(event) => setDraft({ ...draft, [key]: parse(event.target.value, scale) })}
            />
          </label>
        ))}
        {RULES.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={draft[key]}
              onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })}
            />
            {label}
          </label>
        ))}
        <p className="text-sm text-muted">Élimination entre les manches : manuelle.</p>
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="text-[#ff8b8f] sm:col-span-2">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button
          tone="good"
          disabled={!isDirty || errors.length > 0}
          onClick={() => dispatch({ type: 'UPDATE_CONFIG', config: draft })}
        >
          Appliquer les règles
        </Button>
        <Button disabled={!isDirty} onClick={() => setDraft(state.config)}>
          Annuler les modifications
        </Button>
      </div>
    </div>
  );
}
