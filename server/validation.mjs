import { skills, units } from '../src/reading/content.ts'
import { phases } from '../src/reading/phases.ts'

export const EMPTY = { version: 2, students: [], feedback: [], fontScale: 100 }
export const studentCode = (value) => typeof value === 'string' && /^[A-Z0-9][A-Z0-9-]{2,15}$/.test(value)
const text = (value, limit = 500) => typeof value === 'string' && value.length <= limit
const required = (value, limit) => text(value, limit) && value.trim().length > 0
const optional = (value, check) => value === undefined || check(value)
const array = (value, check, limit = 500) => Array.isArray(value) && value.length <= limit && value.every(check)
const date = (value) => text(value, 10) && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
const number = (value, min = 0, max = 10000) => Number.isFinite(value) && value >= min && value <= max
const id = (value) => required(value, 120)
const level = (value) => Number.isInteger(value) && value >= 1 && value <= 7
const lists = (object, keys) => keys.every((key) => array(object[key], (entry) => text(entry), 50))
const identifiers = (values, key) => new Set(values.map((value) => value[key])).size === values.length

function goal(value) {
  return value && id(value.id) && ['fluency', 'comprehension', 'letters', 'spelling', 'vocab', 'math'].includes(value.domain) &&
    required(value.title, 150) && text(value.statement, 4000) && number(value.baseline) && number(value.target) &&
    text(value.unit, 100) && date(value.due) && ['active', 'achieved', 'review'].includes(value.status) &&
    lists(value, ['strategies', 'supports']) && optional(value.skillCode, (code) => text(code, 12)) &&
    optional(value.level, level) && optional(value.homePractice, (practice) => text(practice, 240))
}

function student(value) {
  return value && id(value.id) && studentCode(value.code) && required(value.name, 120) &&
    required(value.grade, 80) && required(value.classroom, 100) && /^#[0-9a-f]{6}$/i.test(value.color) &&
    text(value.interest) && text(value.note, 4000) && lists(value, ['supports']) &&
    optional(value.archivedAt, (archived) => text(archived, 35) && Number.isFinite(Date.parse(archived))) &&
    array(value.goals, goal, 100) && identifiers(value.goals, 'id') &&
    array(value.probes, (probe) => probe && id(probe.id) && date(probe.date) && number(probe.value) &&
      number(probe.errors) && number(probe.accuracy, 0, 100) && text(probe.passage) && optional(probe.note, text) && optional(probe.level, level) &&
      optional(probe.goalId, id) && optional(probe.assistance, (value) => text(value, 80)) &&
      optional(probe.errorTypes, (values) => array(values, (value) => text(value, 80), 12)), 3000) &&
    identifiers(value.probes, 'id') && array(value.results, (result) => result && id(result.id) &&
      date(result.date) && id(result.activityId) && number(result.total, 1) && number(result.score, 0, result.total) &&
      number(result.duration, 0, 86400) && optional(result.kind, (kind) => ['نشاط', 'تقويم ختامي'].includes(kind)) &&
      optional(result.skillCode, (code) => text(code, 12)) && optional(result.goalId, id) &&
      optional(result.level, level), 3000) && identifiers(value.results, 'id')
}

export function workspace(value) {
  return value && value.version === 2 && [100, 112, 125].includes(value.fontScale) &&
    array(value.students, student, 1000) && identifiers(value.students, 'id') && identifiers(value.students, 'code') &&
    array(value.feedback, (item) => item && id(item.id) && text(item.createdAt, 35) &&
      Number.isFinite(Date.parse(item.createdAt)) && text(item.screen) && text(item.name, 120) &&
      ['clear', 'confused', 'problem', 'idea'].includes(item.mood) && text(item.note, 4000), 1000)
}

export function readingSetup(value) {
  if (value?.kind === 'game' && ['matching', 'detective', 'headline', 'clues'].includes(value.gameId))
    return { kind: value.kind, gameId: value.gameId }
  if (value?.kind === 'lesson' && units.some(({ id }) => id === value.unitId) && ['solo', 'pair', 'transfer'].includes(value.work))
    return { kind: value.kind, unitId: value.unitId, work: value.work, ...(value.clearView === true ? { clearView: true } : {}) }
  if (value?.kind === 'assessment' && typeof value.skill === 'string' && typeof value.phase === 'string' &&
    Object.hasOwn(skills, value.skill) && Object.hasOwn(phases, value.phase))
    return { kind: value.kind, skill: value.skill, phase: value.phase }
  return null
}

export function observation(value) {
  const keys = ['turnOne', 'turnTwo', 'evidenceOne', 'evidenceTwo', 'device']
  if (!keys.every((key) => ['unobserved', 'supported', 'reminder', 'independent'].includes(value?.[key]))) return null
  return Object.fromEntries(keys.map((key) => [key, value[key]]))
}
