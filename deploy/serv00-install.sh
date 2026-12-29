#!/bin/sh
# Install the backend packages on Serv00.
# Usage: sh deploy/serv00-install.sh /usr/home/LOGIN/.virtualenvs/bookmyfutsal
set -e
VENV="${1:?Give the virtualenv path}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"

[ -x "$VENV/bin/python" ] || python3.12 -m venv "$VENV"

# One build at a time, or the account's process limit stops it.
export CFLAGS="-I/usr/local/include" CXXFLAGS="-I/usr/local/include" LDFLAGS="-L/usr/local/lib"
export MAKEFLAGS="-j1" MAX_CONCURRENCY=1 CPUCOUNT=1 MSGPACK_PUREPYTHON=1

cpuset -l 0 "$VENV/bin/pip" install --no-cache-dir -r "$HERE/requirements-serv00.txt"
# Without its dependencies: they pull in gRPC, which only Firestore needs.
cpuset -l 0 "$VENV/bin/pip" install --no-cache-dir --no-deps firebase-admin==6.5.0
"$VENV/bin/python" -c "import django, psycopg2, PIL.Image; from firebase_admin import messaging; print('All packages load')"
