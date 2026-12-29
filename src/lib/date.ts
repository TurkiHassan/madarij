const riyadh = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Riyadh', calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit',
})

export function todayISO(date = new Date()) {
  const parts = riyadh.formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value
  return [part('year'), part('month'), part('day')].join('-')
}
