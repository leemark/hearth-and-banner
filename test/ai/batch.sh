# two games at a time: bash test/ai/batch.sh [minutes]
cd "$(dirname "$0")/../.."; M=${1:-36}
printf '%s\n' "map=green seed=1" "map=frost seed=4" "map=green seed=7 levels=hard,easy" "map=dune seed=8 levels=easy,hard" "map=dune seed=3" "map=amber seed=2" | xargs -P 2 -I{} sh -c "node test/ai/run.js v=0 min=$M {}"
