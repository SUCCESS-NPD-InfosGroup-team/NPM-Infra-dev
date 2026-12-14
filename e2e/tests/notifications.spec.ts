import { expect, test, type APIRequestContext } from '@playwright/test'
import { Api } from '../support/api'
import { newTag, TestData } from '../support/data'
import { plusDays, shown, today } from '../support/dates'
import { addresses, Mailpit, type Mail } from '../support/mailpit'

/**
 * SCRUM-270 — E2E of the three e-mail notices of HE-04 against the full local stack: the real backend and
 * its notice job, Keycloak and Mailpit as the fake SMTP. Each test creates its own data through the API,
 * runs the notices as if it were each key day (POST /api/v1/notifications/runs?date=…) and checks in
 * Mailpit that each e-mail arrives once, to the right people, with the right content.
 *
 * The right people are the ACTIVE platform users of each role (SCRUM-313), read from the users API before
 * the tests: Customer Success for HU-01 and HU-03, Operations administrators for HU-02 and in copy of HU-01.
 *
 * Each test uses a client and people of its own, with only the dates its notice needs (no contract end,
 * indefinite assignment or no probation for the others), so one notice never gets in the way of another.
 */

const T = today()

let api: Api
let mailpit: Mailpit
let customerSuccess: string[]
let operations: string[]

test.beforeAll(async ({ playwright }) => {
  const request: APIRequestContext = await playwright.request.newContext()
  api = await Api.asOperations(request)
  mailpit = new Mailpit(request)
  customerSuccess = await api.activeEmails('customer-success')
  operations = await api.activeEmails('operations-administrator')
  const missing = 'sin usuarios ACTIVE del rol: correr ./e2e/seed-test-users.sh (ver LEEME.md)'
  expect(customerSuccess, `Customer Success ${missing}`).not.toHaveLength(0)
  expect(operations, `Operations ${missing}`).not.toHaveLength(0)
})

/** The addresses of a header, sorted, to compare with the users of a role whatever the order. */
function sorted(list: Parameters<typeof addresses>[0]): string[] {
  return addresses(list).sort()
}

/** Runs the notices of each day, in order; none of the e-mails may fail. */
async function runOn(...days: string[]): Promise<void> {
  for (const day of days) {
    const run = await api.runNotices(day)
    expect(run.failed, `envíos fallidos el ${day}`).toBe(0)
  }
}

async function mails(subject: string): Promise<Mail[]> {
  return mailpit.withSubject(subject)
}

test.describe('Avisos por correo (HE-04)', () => {
  test(
    'E2E-N01 HU-01: fin de contrato con el cliente a Customer Success, a los 30 y 15 días, una vez cada uno',
    { tag: ['@SCRUM-270', '@SCRUM-98'] },
    async () => {
      const data = new TestData(api, newTag())
      const contractEnd = plusDays(T, 40)
      const projectId = await data.project('BANESCO', 'Portal', contractEnd)
      const leadId = await data.npdLead('Lorena', 'L')
      // Indefinite assignment: the team counts, and there is no assignment end reminder
      await data.collaborator('Ana', 'A', plusDays(T, -300), false, { projectId, leaderId: leadId, endDate: null })
      const subject = `Fin de contrato próximo: ${data.name('BANESCO')}`

      await test.step('31 días antes: nada', async () => {
        await runOn(plusDays(contractEnd, -31))
        expect(await mails(subject)).toHaveLength(0)
      })

      await test.step('30 días antes: un correo a Customer Success con Operaciones en copia, aunque el job corra dos veces', async () => {
        await runOn(plusDays(contractEnd, -30), plusDays(contractEnd, -30))
        const sent = await mails(subject)
        expect(sent).toHaveLength(1)
        expect(sent[0].Subject).toBe(`${subject} · ${data.name('Portal')} (30 días)`)
        expect(sorted(sent[0].To)).toEqual(customerSuccess)
        expect(sorted(sent[0].Cc)).toEqual(operations)
        const body = (await mailpit.detail(sent[0].ID)).Text
        expect(body).toContain(data.name('Portal'))
        expect(body).toContain(shown(contractEnd))
        expect(body).toContain('Colaboradores: 1')
      })

      await test.step('15 días antes: el segundo y último correo', async () => {
        await runOn(plusDays(contractEnd, -20), plusDays(contractEnd, -15), plusDays(contractEnd, -1), contractEnd,
          plusDays(contractEnd, 1))
        const sent = await mails(subject)
        expect(sent.map((mail) => mail.Subject)).toEqual([
          `${subject} · ${data.name('Portal')} (30 días)`,
          `${subject} · ${data.name('Portal')} (15 días)`,
        ])
      })
    },
  )

  test(
    'E2E-N02 HU-02: fin del periodo de prueba a Operaciones, a los 15, 8 y 1 días, con el formato adjunto',
    { tag: ['@SCRUM-270', '@SCRUM-99'] },
    async () => {
      const data = new TestData(api, newTag())
      // No contract end and indefinite assignment: only the probation notice is due
      const projectId = await data.project('TIGO', 'Soporte', null)
      const leadId = await data.npdLead('Mario', 'L')
      await data.collaborator('Beto', 'B', T, true, { projectId, leaderId: leadId, endDate: null })
      const day90 = plusDays(T, 90)
      const subject = `Fin de periodo de prueba: ${data.name('Beto')}`

      await test.step('16 días antes del día 90: nada', async () => {
        await runOn(plusDays(day90, -16))
        expect(await mails(subject)).toHaveLength(0)
      })

      await test.step('15 días antes: un correo a Operaciones con el formato adjunto, aunque el job corra dos veces', async () => {
        await runOn(plusDays(day90, -15), plusDays(day90, -15))
        const sent = await mails(subject)
        expect(sent).toHaveLength(1)
        expect(sent[0].Subject).toBe(`${subject} (15 días)`)
        expect(sorted(sent[0].To)).toEqual(operations)
        expect(addresses(sent[0].Cc)).toEqual([])
        const detail = await mailpit.detail(sent[0].ID)
        expect(detail.Text).toContain(data.name('Mario'))
        expect(detail.Text).toContain(shown(day90))
        expect(detail.Attachments.map((file) => [file.FileName, file.ContentType])).toEqual([
          ['formato-evaluacion-periodo-prueba.pdf', 'application/pdf'],
        ])
      })

      await test.step('8 y 1 días antes: los reenvíos; nada después del día 90', async () => {
        await runOn(plusDays(day90, -8), plusDays(day90, -2), plusDays(day90, -1), day90, plusDays(day90, 1))
        expect((await mails(subject)).map((mail) => mail.Subject)).toEqual([
          `${subject} (15 días)`,
          `${subject} (8 días)`,
          `${subject} (1 día)`,
        ])
      })
    },
  )

  test(
    'E2E-N03 HU-03: fin de asignación a Customer Success, a los 30, 15 y 7 días, un correo por cliente y fecha',
    { tag: ['@SCRUM-270', '@SCRUM-100'] },
    async () => {
      const data = new TestData(api, newTag())
      // No contract end and nobody on probation: only the assignment end reminder is due
      const projectId = await data.project('COPA', 'Check-in', null)
      const leadId = await data.npdLead('Noel', 'L')
      const end = plusDays(T, 35)
      await data.collaborator('Carla', 'C', plusDays(T, -300), false, { projectId, leaderId: leadId, endDate: end })
      await data.collaborator('Dario', 'D', plusDays(T, -300), false, { projectId, leaderId: leadId, endDate: end })
      const subject = `Asignaciones por terminar: ${data.name('COPA')} · ${shown(end)}`

      await test.step('31 días antes: nada', async () => {
        await runOn(plusDays(end, -31))
        expect(await mails(subject)).toHaveLength(0)
      })

      await test.step('30 días antes: un solo correo con las dos personas, a Customer Success sin copia', async () => {
        await runOn(plusDays(end, -30), plusDays(end, -30))
        const sent = await mails(subject)
        expect(sent).toHaveLength(1)
        expect(sent[0].Subject).toBe(`${subject} (30 días)`)
        expect(sorted(sent[0].To)).toEqual(customerSuccess)
        expect(addresses(sent[0].Cc)).toEqual([])
        const body = (await mailpit.detail(sent[0].ID)).Text
        expect(body).toContain(data.name('Carla'))
        expect(body).toContain(data.name('Dario'))
      })

      await test.step('15 y 7 días antes: el segundo y el tercero; nada después de la fecha', async () => {
        await runOn(plusDays(end, -15), plusDays(end, -8), plusDays(end, -7), end, plusDays(end, 1))
        expect((await mails(subject)).map((mail) => mail.Subject)).toEqual([
          `${subject} (30 días)`,
          `${subject} (15 días)`,
          `${subject} (7 días)`,
        ])
      })
    },
  )
})
