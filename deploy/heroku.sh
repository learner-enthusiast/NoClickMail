#!/usr/bin/env bash
# Build the backend and release it to Heroku: bash deploy/heroku.sh <app-name>
set -euo pipefail
app="${1:?usage: bash deploy/heroku.sh <app-name>}"
cd "$(dirname "$0")/.."

for target in web release; do
  # Heroku's registry rejects images that carry provenance data.
  docker build --platform linux/amd64 --provenance=false \
    -f deploy/heroku.Dockerfile --target "$target" -t "registry.heroku.com/$app/$target" .
done

heroku container:login
docker push "registry.heroku.com/$app/web"
docker push "registry.heroku.com/$app/release"
heroku container:release web release --app "$app"
