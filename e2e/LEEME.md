# Pruebas E2E contra el stack completo

Pruebas de extremo a extremo que corren contra el stack local de este repo (`docker compose up --build`):
el backend real con su job de avisos, Keycloak y Mailpit como SMTP falso. Nada se simula. A diferencia de
las E2E del frontend (que simulan la API en el navegador y corren en el CI), estas necesitan el stack
levantado, así que se corren a mano.

| Archivo | Tarea | Qué prueba |
|---------|-------|------------|
| `tests/notifications.spec.ts` | SCRUM-270 | Los tres avisos por correo de HE-04: fin de contrato a Customer Success con Operaciones en copia (SCRUM-98), fin del periodo de prueba a Operaciones (SCRUM-99) y fin de asignación a Customer Success (SCRUM-100). Cada correo llega una vez, a los usuarios ACTIVE del rol (SCRUM-313) y con su contenido; el job no los duplica. |

## Requisitos

- Node 20 o superior.
- El stack arriba con el backend construido desde `develop` (los avisos están desde los PR #163–#178):
  ```sh
  git submodule update --remote NPD-RP-Backend
  docker compose up --build
  ```
- El backend en modo dev (`APP_DEV_MODE=true`, el valor por defecto del compose): las pruebas usan
  `POST /api/v1/notifications/runs?date=…` para correr los avisos como si fuera cada día clave.
- Los usuarios de prueba, uno por rol, en el realm `npd` y en la tabla `app_user` como ACTIVE (los avisos
  van a los usuarios ACTIVE de cada rol, SCRUM-313). Con el stack arriba; se puede repetir sin problema:
  ```sh
  KEYCLOAK_ADMIN_PASSWORD=... ./e2e/seed-test-users.sh
  ```

## Preparar el stack local (una sola vez por volumen)

1. **Datos.** Sin el planificador importado los catálogos están vacíos y las pruebas fallan con «el catálogo positions está vacío». Importarlo como dice el README de este repo (sección *Planner import*), por ejemplo desde `npd-import/` (ignorada por git). Cuando aparezca `Planner import finished`, cerrar con Ctrl+C.
2. **Usuarios.** El realm de desarrollo usa el correo como nombre de usuario: el script crea `ops.test@example.test`, y ese es el valor de `E2E_OPS_USER`. También registra `ops.test@example.test` y `cs.test@example.test` como usuarios ACTIVE de la plataforma: sin ellos las pruebas fallan con «sin usuarios ACTIVE del rol». Un volumen sembrado antes de SCRUM-313 necesita correr el script otra vez.
3. **Audiencia del token.** El backend valida cada token con la introspección de Keycloak como `npd-backend`, y Keycloak responde `active: false` si `npd-backend` no está en el `aud`. Los tokens del frontend lo traen; los de `admin-cli`, que usa esta suite, no. Sin este paso todo responde 401 «Sesión no válida»:
   ```powershell
   docker compose cp e2e/kc-e2e-audience.sh keycloak:/tmp/kc.sh
   docker compose exec -T keycloak sh /tmp/kc.sh
   ```
4. En Windows PowerShell, usar `npm.cmd` en lugar de `npm` si la política de ejecución bloquea los scripts.

## Ejecución

```sh
cd e2e
npm install
cp .env.e2e.example .env.e2e      # completar E2E_OPS_USER y E2E_OPS_PASS (ops.test@example.test / Ops-Test-2026! si se usó el script)
npm test
npm run report                    # reporte HTML con cada paso
```

Evidencia: `e2e-report/` (HTML) y `e2e-results/junit.xml`. Los correos quedan en Mailpit
(http://localhost:8025) para verlos y tomar capturas.

## Cómo funcionan

- **Token real.** Cada corrida inicia sesión como Operations administrator en Keycloak con el cliente
  `admin-cli` del realm de desarrollo (permite usuario y contraseña) y llama a la API con ese token.
- **Datos propios.** Cada prueba crea por la API su cliente, proyecto, líder NPD y colaboradores, con una
  etiqueta única en los nombres («E2E <etiqueta> …»). Los correos se buscan en Mailpit por esa etiqueta,
  así que no se confunden con los de los datos importados ni con los de corridas anteriores.
- **Destinatarios.** Antes de las pruebas se leen los usuarios ACTIVE de cada rol con
  `GET /api/v1/access/users`, y cada correo debe ir exactamente a ellos: Customer Success en HU-01 y HU-03,
  Operations administrators en HU-02 y en copia de HU-01. Un usuario PENDING no recibe nada.
- **Fechas.** Las fechas se calculan desde hoy en America/Bogota y los avisos se corren con `?date=` en
  los días clave (antes del umbral, en el umbral dos veces, en los reenvíos y después del fin).
- **Datos que quedan.** No hay endpoint para borrar, así que los registros «E2E …» quedan en la base
  local. Para empezar de cero: `docker compose stop` y `docker volume rm success_pgdata` (ver README).
- **Una prueba a la vez** (`workers: 1`): cada corrida de avisos envía también los de otros datos.

## Variables (`.env.e2e`)

| Variable | Por defecto | Para qué |
|----------|-------------|----------|
| `E2E_API_URL` | `http://localhost:8080` | Backend |
| `E2E_KEYCLOAK_URL` | `http://localhost:8081` | Keycloak, para el token |
| `E2E_MAILPIT_URL` | `http://localhost:8025` | API de Mailpit |
| `E2E_OPS_USER` / `E2E_OPS_PASS` | — | Operations administrator |
