#!/bin/sh
# Gibt den Ordnern den gewünschten Besitzer und startet die App ohne root-Rechte.
set -eu
PUID="${PUID:-1000}"
PGID="${PGID:-1000}"
mkdir -p /data /imports/.downloads
chown -R "$PUID:$PGID" /data || echo "Hinweis: Besitzer von /data nicht änderbar."
chown -R "$PUID:$PGID" /imports || echo "Hinweis: Importordner nicht änderbar."
exec gosu "$PUID:$PGID" python /app/main.py
