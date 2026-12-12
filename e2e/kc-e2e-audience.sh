# Solo para el stack LOCAL. El backend valida cada token con la introspección de Keycloak como npd-backend, y
# Keycloak responde active:false si npd-backend no está en el "aud" del token. Los tokens del frontend lo traen
# (mapper de npd-frontend); los de admin-cli, que usa la suite E2E, no. Este script le agrega ese mapper a admin-cli.
# Uso desde la raiz de NPM-Infra-dev: docker compose cp e2e/kc-e2e-audience.sh keycloak:/tmp/kc.sh; docker compose exec -T keycloak sh /tmp/kc.sh
set -e
KC=/opt/keycloak/bin/kcadm.sh
$KC config credentials --server http://localhost:8080 --realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null
ID=$($KC get clients -r npd -q clientId=admin-cli --fields id --format csv --noquotes)
if $KC get "clients/$ID/protocol-mappers/models" -r npd --fields name --format csv --noquotes | grep -qx 'audience npd-backend'; then
  echo "admin-cli ya tiene el mapper 'audience npd-backend'"
  exit 0
fi
cat > /tmp/mapper.json <<'JSON'
{"name":"audience npd-backend","protocol":"openid-connect","protocolMapper":"oidc-audience-mapper",
 "config":{"included.client.audience":"npd-backend","access.token.claim":"true","introspection.token.claim":"true","id.token.claim":"false"}}
JSON
$KC create "clients/$ID/protocol-mappers/models" -r npd -f /tmp/mapper.json
echo "listo: los tokens de admin-cli ahora incluyen aud npd-backend"
