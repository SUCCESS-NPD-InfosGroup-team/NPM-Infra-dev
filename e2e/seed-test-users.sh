#!/usr/bin/env bash
# Crea los 4 usuarios de prueba (uno por rol) en el Keycloak del docker compose de este repo.
# Correr desde la raíz del repo de infra (donde está docker-compose.yaml): ./e2e/seed-test-users.sh
# Uso: KEYCLOAK_ADMIN_PASSWORD=... ./seed-test-users.sh   (las claves de abajo son SOLO para pruebas locales)
set -euo pipefail
export MSYS_NO_PATHCONV=1
KC="docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh"

$KC config credentials --server http://localhost:8080 --realm master \
  --user "${KEYCLOAK_ADMIN:-admin}" --password "${KEYCLOAK_ADMIN_PASSWORD:?define KEYCLOAK_ADMIN_PASSWORD}"

crear() { # usuario rol nombre apellido clave
  $KC create users -r npd -s username="$1" -s email="$1@example.test" \
    -s firstName="$3" -s lastName="$4" -s enabled=true -s emailVerified=true
  $KC set-password -r npd --username "$1" --new-password "$5"
  $KC add-roles -r npd --uusername "$1" --rolename "$2"
}

crear ops.test   operations-administrator Operaciones     Prueba 'Ops-Test-2026!'
crear lead.test  npd-leader               Lider           Prueba 'Lead-Test-2026!'
crear cs.test    customer-success         CustomerSuccess Prueba 'Cs-Test-2026!'
crear guest.test guest                    Invitado        Prueba 'Guest-Test-2026!'
