import type { Api } from './api'

/**
 * Test data created through the real API, as the Operations administrator would. Every name carries a
 * tag unique to the run («E2E <tag> …»), so the e-mails of this run are found among the ones of the
 * imported data and of earlier runs. The data stays in the local database (there is no delete endpoint);
 * the tags keep runs apart.
 */
export function newTag(): string {
  return Date.now().toString(36)
}

interface Created {
  id: number
}

interface Catalogs {
  positionId: number
  workModeId: number
  genderId: number
}

export class TestData {
  private catalogs?: Catalogs

  constructor(
    private readonly api: Api,
    readonly tag: string,
  ) {}

  /** «E2E <tag> <name>», the name every record of this run gets. */
  name(name: string): string {
    return `E2E ${this.tag} ${name}`
  }

  /** A project of a new client, with or without client contract end. */
  async project(client: string, project: string, contractEndDate: string | null): Promise<number> {
    const created = await this.api.post<Created>('/planner/projects', {
      newClient: { name: this.name(client), isInternal: false },
      name: this.name(project),
      contractEndDate,
    })
    return created.id
  }

  /** An NPD lead: only an employee record, no project and no user (SCRUM-242). */
  async npdLead(name: string, code: string): Promise<number> {
    const created = await this.api.post<Created>('/planner/resources/npd-leads', {
      employeeNumber: this.code(code),
      name: this.name(name),
      ...(await this.catalogIds()),
      hireDate: '2020-01-15',
      status: 'ACTIVO',
    })
    return created.id
  }

  /**
   * A collaborator on a project, with an end date or indefinite, on probation or not.
   *
   * @param assignment project, NPD lead and end date (`null` = indefinite)
   */
  async collaborator(
    name: string,
    code: string,
    hireDate: string,
    onProbation: boolean,
    assignment: { projectId: number; leaderId: number; endDate: string | null },
  ): Promise<number> {
    const created = await this.api.post<Created>('/planner/resources', {
      employeeNumber: this.code(code),
      name: this.name(name),
      ...(await this.catalogIds()),
      hireDate,
      onProbation,
      status: 'ACTIVO',
      assignment: {
        projectId: assignment.projectId,
        leaderId: assignment.leaderId,
        endDate: assignment.endDate,
        indefinite: assignment.endDate === null,
      },
    })
    return created.id
  }

  /** Employee number unique to the run: at most 20 characters. */
  private code(code: string): string {
    return `${code}-${this.tag}`.slice(0, 20)
  }

  private async catalogIds(): Promise<Catalogs> {
    this.catalogs ??= {
      positionId: await this.api.firstOf('positions'),
      workModeId: await this.api.firstOf('work-modes'),
      genderId: await this.api.firstOf('genders'),
    }
    return this.catalogs
  }
}
