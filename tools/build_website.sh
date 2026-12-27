#!/bin/sh
# Builds the website into target/book: tools/build_website.sh [path/to/mdbook]
# English goes first, it empties the folder. The first page of each language is its index.html.
set -e
cd "$(dirname "$0")/.."
# The demo is added by tools/build_demo.sh, which needs more tools.
for book in docs docs/cs docs/de; do "${1:-mdbook}" build "$book"; done
