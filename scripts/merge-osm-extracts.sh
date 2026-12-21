#!/usr/bin/env bash
# merge-osm-extracts.sh: une dos extractos vecinos en uno que se pueda recortar.
#
# `osmium merge` quita los objetos idénticos, pero si un mismo objeto viene
# con versiones distintas en los dos extractos (alguien lo editó entre un
# recorte y otro) conserva las dos, y `osmium extract` se para después con
# «Node ID twice in input». `time-filter` sin fecha deja solo la última
# versión de cada objeto. Al final se comprueba que no queda ninguna repetida.
#
# Uso: scripts/merge-osm-extracts.sh A.osm.pbf B.osm.pbf SALIDA.osm.pbf
#      scripts/merge-osm-extracts.sh --self-test
set -euo pipefail

merge() {
  local tmp="$3.merge.osm.pbf"
  osmium merge --overwrite -o "$tmp" "$1" "$2"
  osmium time-filter --overwrite -o "$3" "$tmp"
  rm -f "$tmp"
  local multi
  multi="$(osmium fileinfo -e -g data.multiple_versions "$3")"
  if [[ "$multi" != "no" ]]; then
    echo "::error::quedan objetos con varias versiones tras la unión (multiple_versions=$multi)" >&2
    exit 1
  fi
}

self_test() {
  local d
  d="$(mktemp -d)"
  node() { echo "  <node id='$1' version='$2' timestamp='$3' lat='$4' lon='$5'/>"; }
  { echo "<osm version='0.6'>"; node 1 1 2026-01-01T00:00:00Z 1 1; node 2 1 2026-01-01T00:00:00Z 2 2; echo "</osm>"; } > "$d/a.osm"
  { echo "<osm version='0.6'>"; node 1 1 2026-01-01T00:00:00Z 1 1; node 2 2 2026-01-02T00:00:00Z 2 2.5; node 3 1 2026-01-01T00:00:00Z 3 3; echo "</osm>"; } > "$d/b.osm"
  osmium cat -o "$d/a.osm.pbf" "$d/a.osm"
  osmium cat -o "$d/b.osm.pbf" "$d/b.osm"
  merge "$d/a.osm.pbf" "$d/b.osm.pbf" "$d/ok.osm.pbf"
  osmium extract -b 0,0,4,4 --strategy smart -o "$d/cut.osm.pbf" "$d/ok.osm.pbf"
  local got
  got="$(osmium cat -f opl "$d/cut.osm.pbf" | cut -d' ' -f1,2 | tr '\n' ';')"
  [[ "$got" == "n1 v1;n2 v2;n3 v1;" ]] || { echo "::error::unión inesperada: $got"; exit 1; }
  echo "merge-osm-extracts: PASS"
}

if [[ "${1:-}" == "--self-test" ]]; then self_test; else merge "$1" "$2" "$3"; fi
