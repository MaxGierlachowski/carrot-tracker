#!/bin/sh
# Container entrypoint: bring PocketBase to the schema of this build, then serve.
#
# PB_SYNC_ON_BOOT=false skips the sync for any environment that must not be
# touched (for example a preview branch pointed at shared data).
#
# set -e matters: when the sync cannot take its pre-deploy backup it exits 1
# before changing the schema, and the container must then stop rather than
# serve new code against the old schema (docs/POCKETBASE.md).
set -e

if [ "${PB_SYNC_ON_BOOT:-true}" = "true" ]; then
  echo "entrypoint: syncing PocketBase schema"
  node ./scripts/pb-sync.js
else
  echo "entrypoint: PB_SYNC_ON_BOOT=false, skipping schema sync"
fi

exec node ./dist/server/entry.mjs
