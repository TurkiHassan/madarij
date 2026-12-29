import React from 'react'
import { GRADE_LABEL, levelLabel } from '../data/skills'

export function LevelSelect({ id, label, value, emptyLabel, onChange }: {
  id: string
  label: string
  value: number
  emptyLabel?: string
  onChange: (level: number) => void
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {emptyLabel && <option value={0}>{emptyLabel}</option>}
        {Object.keys(GRADE_LABEL).map((level) => (
          <option key={level} value={level}>{levelLabel(Number(level))}</option>
        ))}
      </select>
    </div>
  )
}
