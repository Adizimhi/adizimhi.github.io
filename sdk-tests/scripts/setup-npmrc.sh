#!/usr/bin/env bash
# Writes sdk-tests/.npmrc from NPM_REGISTRY_URL and NPM_INSTALL_TOKEN in .env (or the shell).
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env ]; then set -a; . ./.env; set +a; fi
: "${NPM_REGISTRY_URL:?Set NPM_REGISTRY_URL in .env (without https://)}"
: "${NPM_INSTALL_TOKEN:?Set NPM_INSTALL_TOKEN in .env (double base64-encoded)}"
REG="${NPM_REGISTRY_URL#https://}"
REG="${REG%/}"
cat > .npmrc <<NPMRC
@acsbe:registry=https://${REG}/
//${REG}/:username=_json_key_base64
//${REG}/:_password=${NPM_INSTALL_TOKEN}
//${REG}/:always-auth=true
NPMRC
chmod 600 .npmrc
echo "Wrote .npmrc for registry ${REG}"
