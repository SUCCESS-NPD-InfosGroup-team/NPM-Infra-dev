import { expect, type APIRequestContext } from '@playwright/test'
import { env } from './env'

/**
 * Real backend of the local stack, called as the Operations administrator with a real Keycloak token.
 * The token comes from the `admin-cli` client of the `npd` realm (direct access grants, dev realm only).
 */
export class Api {
  private constructor(
    private readonly request: APIRequestContext,
    private readonly token: string,
  ) {}

  static async asOperations(request: APIRequestContext): Promise<Api> {
    const response = await request.post(`${env.keycloakUrl}/realms/npd/protocol/openid-connect/token`, {
      form: { grant_type: 'password', client_id: 'admin-cli', username: env.opsUser(), password: env.opsPass() },
    })
    expect(response.ok(), `login de ${env.opsUser()} en Keycloak: ${await response.text()}`).toBeTruthy()
    const { access_token: token } = (await response.json()) as { access_token: string }
    return new Api(request, token)
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.request.get(`${env.apiUrl}/api/v1${path}`, { headers: this.auth() })
    expect(response.ok(), `GET ${path}: ${response.status()} ${await response.text()}`).toBeTruthy()
    return (await response.json()) as T
  }

  async post<T>(path: string, data?: unknown): Promise<T> {
    const response = await this.request.post(`${env.apiUrl}/api/v1${path}`, { headers: this.auth(), data })
    expect(response.ok(), `POST ${path}: ${response.status()} ${await response.text()}`).toBeTruthy()
    return (await response.json()) as T
  }

  /** First item of a catalog (positions, work-modes, genders…), enough for test data. */
  async firstOf(catalog: string): Promise<number> {
    const { items } = await this.get<{ items: { id: number }[] }>(`/planner/catalogs/${catalog}`)
    expect(items.length, `el catálogo ${catalog} está vacío`).toBeGreaterThan(0)
    return items[0].id
  }

  /**
   * The e-mails of the ACTIVE platform users of a role, sorted: who the notices must go to (SCRUM-313).
   * Reads every page of the users list.
   */
  async activeEmails(role: string): Promise<string[]> {
    const emails: string[] = []
    for (let page = 0; ; page++) {
      const { items, page: info } = await this.get<UserPage>(`/access/users?page=${page}&size=100`)
      emails.push(...items.filter((user) => user.role === role && user.state === 'ACTIVE').map((user) => user.email))
      if (page + 1 >= info.totalPages) {
        return emails.sort()
      }
    }
  }

  /** Runs the e-mail notices as if it were `date` (dev mode only, SCRUM-27 Decision 5). */
  async runNotices(date: string): Promise<NoticeRun> {
    return this.post<NoticeRun>(`/notifications/runs?date=${date}`)
  }

  private auth(): Record<string, string> {
    return { Authorization: `Bearer ${this.token}` }
  }
}

interface UserPage {
  items: { email: string; role: string; state: string }[]
  page: { totalPages: number }
}

export interface NoticeRun {
  recorded: number
  sent: number
  pending: number
  failed: number
}
