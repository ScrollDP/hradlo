#!/bin/sh
# Builds the demo for the website: tools/build_demo.sh [folder], target/book/demo by default.
# It needs Node.js and once: rustup target add wasm32-wasip1
set -e
case ${1:-} in "") to=$(cd "$(dirname "$0")/.." && pwd)/target/book/demo;; /*) to=$1;; *) to=$PWD/$1;; esac
cd "$(dirname "$0")/.."
cargo build -p hradlo-demo --profile demo --target wasm32-wasip1
node demo/build.mjs "${CARGO_TARGET_DIR:-target}/wasm32-wasip1/demo/hradlo_demo.wasm" "$to"
