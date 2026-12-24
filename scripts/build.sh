#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build --locked --target wasm32-unknown-unknown --release
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
wasm-bindgen --target web --no-typescript --out-dir "$tmp" target/wasm32-unknown-unknown/release/readability_wasm.wasm
mkdir -p dist
cp web/{_headers,analytics.js,style.css,landscape.svg,book.svg} "$tmp/readability_wasm_bg.wasm" dist/
printf 'readability.colinknapp.com' > dist/CNAME
touch dist/.nojekyll
node - "$tmp" <<'JS'
const fs = require('node:fs')
const bytes = fs.readFileSync('dist/readability_wasm_bg.wasm')
const sha = require('node:crypto').createHash('sha256').update(bytes).digest('hex')
const read = path => fs.readFileSync(path,'utf8')
const csp = read('dist/_headers').match(/Content-Security-Policy: (.*)/)[1]
fs.writeFileSync('dist/index.html',read('web/index.html').replace('@CSP@',csp).replace('@SHA@',sha).replace('@SIZE@',bytes.length))
// Keep only synchronous bindings. Fail closed if the pinned CLI changes its glue.
const glue = read(process.argv[2]+'/readability_wasm.js').split('async function __wbg_init(')[0]
  .replace(/const EXPECTED_RESPONSE_TYPES[\s\S]*?(?=function __wbg_get_imports)/,'')
  .replace('__wbg_init.__wbindgen_wasm_module', 'initSync.__wbindgen_wasm_module')
if (!glue.includes('function initSync(') || glue.includes('fetch(')) throw Error('Unexpected bindings')
fs.writeFileSync('dist/app.js',glue+"\ninitSync({ module: Uint8Array.from(atob('"+bytes.toString('base64')+"'), c => c.charCodeAt(0)) });\n"+read('web/app.js'))
JS
