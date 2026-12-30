#!/bin/sh
set -eu
# Apply reviewed migrations once in the release job, never during web startup.
node ./node_modules/prisma/build/index.js migrate status
exec node server.js
