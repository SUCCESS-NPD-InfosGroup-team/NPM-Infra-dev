import type { APIRequestContext } from '@playwright/test'
import { env } from './env'

/** An e-mail caught by Mailpit, as its API summarizes it. */
export interface Mail {
  ID: string
  Subject: string
  From: Address
  To: Address[]
  Cc: Address[] | null
  Attachments: number
}

interface Address {
  Name: string
  Address: string
}

interface MailDetail {
  Text: string
  HTML: string
  Attachments: { FileName: string; ContentType: string; Size: number }[]
}

/**
 * Mailpit of the local stack (http://localhost:8025), where the backend sends the notices. The mailbox is
 * shared with Keycloak and with notices of other data, so every search filters by the unique tag of the
 * test run, which goes in the names of the data the test creates and so in the subjects.
 */
export class Mailpit {
  constructor(private readonly request: APIRequestContext) {}

  /** E-mails whose subject contains a text, oldest first. */
  async withSubject(text: string): Promise<Mail[]> {
    const response = await this.request.get(`${env.mailpitUrl}/api/v1/search`, {
      params: { query: `subject:"${text}"`, limit: 200 },
    })
    if (!response.ok()) {
      throw new Error(`Mailpit no respondió (${response.status()}). ¿Está arriba el stack?`)
    }
    const { messages } = (await response.json()) as { messages: Mail[] }
    return [...messages].reverse()
  }

  /** Body and attachments of one e-mail. */
  async detail(id: string): Promise<MailDetail> {
    const response = await this.request.get(`${env.mailpitUrl}/api/v1/message/${id}`)
    if (!response.ok()) {
      throw new Error(`Mailpit no encontró el correo ${id} (${response.status()})`)
    }
    return (await response.json()) as MailDetail
  }
}

/** The addresses of a list of recipients. */
export function addresses(list: Address[] | null): string[] {
  return (list ?? []).map((address) => address.Address)
}
