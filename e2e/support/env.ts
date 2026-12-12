/** Settings of the E2E run, from `.env.e2e` (see `.env.e2e.example`). */

function optional(name: string, fallback: string): string {
  return process.env[name] || fallback
}

function required(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Falta la variable ${name}. Copia .env.e2e.example a .env.e2e y complétala.`)
  }
  return value
}

export const env = {
  apiUrl: optional('E2E_API_URL', 'http://localhost:8080'),
  keycloakUrl: optional('E2E_KEYCLOAK_URL', 'http://localhost:8081'),
  mailpitUrl: optional('E2E_MAILPIT_URL', 'http://localhost:8025'),
  opsUser: () => required('E2E_OPS_USER'),
  opsPass: () => required('E2E_OPS_PASS'),
  salesTo: optional('E2E_SALES_TO', 'ventas@npd.test'),
  customerSuccessTo: optional('E2E_CUSTOMER_SUCCESS_TO', 'customer.success@npd.test'),
  operationsTo: optional('E2E_OPERATIONS_TO', 'operaciones@npd.test'),
}
