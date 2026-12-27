import { Flag } from 'lucide-react'
import { studyOutcomes, type Study, type StudyOutcome } from '../shared'
import { studyOutcomeName, t } from './data'
import './study-outcome.css'

const balanceLabel = () => t('Balance del estudio', 'Study outcome', 'Studienbilanz')

// This is an explicit assessment of the study's objective, never a roll-up of
// test outcomes, finding verdicts, signatures or prediction reviews.
export function OutcomeBadge({ study }: { study: Study }) {
  if (study.status !== 'closed') return null
  const value = study.studyOutcome ?? null
  return (
    <span className="study-outcome" data-outcome={value ?? 'unset'} title={balanceLabel()}>
      <Flag aria-hidden size={13} />
      {studyOutcomeName(value)}
    </span>
  )
}

export function OutcomeField({
  value,
  onChange,
}: {
  value: StudyOutcome | null
  onChange: (value: StudyOutcome | null) => void
}) {
  return (
    <div className="study-outcome-field">
      <label>
        {balanceLabel()}
        <select
          name="studyOutcome"
          value={value ?? ''}
          aria-describedby="study-outcome-help"
          onChange={(e) => onChange(studyOutcomes.find((key) => key === e.target.value) ?? null)}
        >
          <option value="">{studyOutcomeName(null)}</option>
          {studyOutcomes.map((key) => (
            <option key={key} value={key}>
              {studyOutcomeName(key)}
            </option>
          ))}
        </select>
      </label>
      <small id="study-outcome-help">
        {t(
          'Evaluá si el estudio respondió la pregunta inicial. Un resultado negativo también puede cumplir el objetivo. Usá «Fallido» si el método no funcionó e «Inconcluso» si la evidencia no alcanza.',
          'Assess whether the study answered the original question. A negative result can still meet the goal. Choose “Failed” if the method failed and “Inconclusive” if the evidence was insufficient.',
          'Bewerte, ob die Studie die Ausgangsfrage beantwortet hat. Auch ein negatives Ergebnis kann das Ziel erfüllen. Wähle „Fehlgeschlagen“, wenn die Methode versagt hat, und „Nicht eindeutig“, wenn die Daten nicht ausreichen.',
        )}
      </small>
    </div>
  )
}

export function OutcomeFilters() {
  return (
    <optgroup label={t('Balance al cierre', 'Outcome at closure', 'Bilanz bei Abschluss')}>
      {studyOutcomes.map((key) => (
        <option key={key} value={'outcome:' + key}>
          {studyOutcomeName(key)}
        </option>
      ))}
      <option value="outcome:unset">{studyOutcomeName(null)}</option>
    </optgroup>
  )
}
