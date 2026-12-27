#!/bin/sh
# Gibt den Ordnern den gewünschten Besitzer und startet die App ohne root-Rechte.
set -eu
PUID="${PUID:-1000}"
PGID="${PGID:-1000}"
mkdir -p /data /imports/.downloads

# Keep the writable roots usable on every start. Large imported ZIM files are
# only recursively reassigned when the configured IDs change (or on first boot).
chown "$PUID:$PGID" /imports /imports/.downloads || echo "Hinweis: Besitzer des Importordners nicht änderbar."
ownership_ids="$PUID:$PGID"
stored_ids="$(cat /data/.zimidex-ownership 2>/dev/null || true)"
if [ "$stored_ids" != "$ownership_ids" ]; then
    ownership_ok=1
    chown -R "$ownership_ids" /data || ownership_ok=0
    chown -R "$ownership_ids" /imports || ownership_ok=0
    if [ "$ownership_ok" -eq 1 ]; then
        printf '%s\n' "$ownership_ids" > /data/.zimidex-ownership
        chown "$ownership_ids" /data/.zimidex-ownership
    else
        echo "Hinweis: Dateibesitz konnte nicht vollständig angepasst werden; erneuter Versuch beim nächsten Start."
    fi
fi
exec gosu "$PUID:$PGID" python /app/main.py
