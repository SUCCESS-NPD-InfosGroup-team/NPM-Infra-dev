/** Dates of the business time zone (America/Bogota), as the backend counts them, in ISO `AAAA-MM-DD`. */

const BOGOTA = 'America/Bogota'

/** Today in Bogota. */
export function today(): string {
  // en-CA formats as AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: BOGOTA }).format(new Date())
}

/** A day plus some calendar days (negative to go back). */
export function plusDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** `dd/MM/yyyy`, as the e-mails show dates. */
export function shown(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}
