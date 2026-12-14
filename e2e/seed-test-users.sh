#!/usr/bin/env bash
# Crea los 4 usuarios de prueba (uno por rol) en el Keycloak del docker compose de este repo, y los registra
# como usuarios ACTIVE de la plataforma (tabla app_user): los avisos por correo van a los usuarios ACTIVE de
# cada rol (SCRUM-313), así que sin este registro no tendrían destinatarios.
# Correr desde la raíz del repo de infra (donde está docker-compose.yaml), con el stack arriba: ./e2e/seed-test-users.sh
# Uso: KEYCLOAK_ADMIN_PASSWORD=... ./seed-test-users.sh   (las claves de abajo son SOLO para pruebas locales)
# Se puede repetir: un usuario que ya existe en Keycloak no se vuelve a crear, y su fila de app_user se actualiza.
set -euo pipefail
export MSYS_NO_PATHCONV=1
KC="docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh"

$KC config credentials --server http://localhost:8080 --realm master \
  --user "${KEYCLOAK_ADMIN:-admin}" --password "${KEYCLOAK_ADMIN_PASSWORD:?define KEYCLOAK_ADMIN_PASSWORD}"

id_keycloak() { # correo
  $KC get users -r npd -q email="$1" -q exact=true --fields id --format csv --noquotes | tr -d '\r'
}

crear() { # usuario rol nombre apellido clave
  local email="$1@example.test"
  if [ -z "$(id_keycloak "$email")" ]; then
    $KC create users -r npd -s username="$1" -s email="$email" \
      -s firstName="$3" -s lastName="$4" -s enabled=true -s emailVerified=true
    $KC set-password -r npd --username "$1" --new-password "$5"
    $KC add-roles -r npd --uusername "$1" --rolename "$2"
  fi
  # Usuario de la plataforma, ACTIVE como si ya hubiera entrado (los PENDING no reciben avisos)
  docker compose exec -T postgres sh -c 'exec psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' sh \
    -v kid="$(id_keycloak "$email")" -v email="$email" -v role="$2" -v name="$3 $4" <<'SQL'
INSERT INTO app_user (keycloak_id, full_name, email, role, state, created_at, created_by)
VALUES (:'kid'::uuid, :'name', :'email', :'role', 'ACTIVE', now(), 'seed-test-users')
ON CONFLICT (email) DO UPDATE SET keycloak_id = EXCLUDED.keycloak_id, role = EXCLUDED.role, state = 'ACTIVE';
SQL
}

crear ops.test   operations-administrator Operaciones     Prueba 'Ops-Test-2026!'
crear lead.test  npd-leader               Lider           Prueba 'Lead-Test-2026!'
crear cs.test    customer-success         CustomerSuccess Prueba 'Cs-Test-2026!'
crear guest.test guest                    Invitado        Prueba 'Guest-Test-2026!'
