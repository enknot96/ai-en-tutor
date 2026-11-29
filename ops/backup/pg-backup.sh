#!/usr/bin/env bash
# Daily dump of the piyo database. Installed as /usr/local/bin/pg-backup.sh and run by
# pg-backup.service (user: postgres) once a day. The folder is made by hand, see ops/README.md
set -euo pipefail

DIR=/var/backups/pg
OUT="$DIR/piyo-$(date +%Y%m%d-%H%M%S).sql.gz"

# pipefail makes the script fail when pg_dump fails, so a broken dump is not kept as a good one
pg_dump --no-owner piyo | gzip > "$OUT"
chmod 600 "$OUT"

# Keep the newest 7 dumps
ls -1t "$DIR"/piyo-*.sql.gz | tail -n +8 | xargs -r rm -f

echo "backup written: $OUT"
