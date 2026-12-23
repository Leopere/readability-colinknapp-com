# readability-colinknapp-com
Privacy-first client-side WebAssembly readability scanner for readability.colinknapp.com

## Build and verify

The checked-in dist directory is the deployment root. Edit web/ and src/, then regenerate dist/ and commit it with the sources. Tested on Linux with Node 22, Rust 1.100.1 and wasm-bindgen 0.2.105.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.105 --locked
cargo test
scripts/build.sh
npm install --no-save --package-lock=false playwright@1.66.1
npx playwright install chromium
node scripts/verify.cjs
```

The verifier starts a loopback server with the headers in dist/_headers. It checks Chromium for CSP violations and network traffic, compares the compiled module with the downloadable binary, observes calls to the WASM export, checks independent score fixtures and exercises offline editing. Screenshots go to ~/job/shots/.

## How scoring works

The scanner treats each nonempty line containing a word as a paragraph. Sentence boundaries include terminal punctuation and line endings. Common abbreviations and decimal points stay inside a sentence. Compounds and contractions count as one word. English vowel groups, ending rules and pronunciation exceptions estimate syllables. Numbers count as tokens without expanding them to spoken phrases. Unusual spellings, names and ambiguous abbreviations can affect results.

Flesch Reading Ease and Flesch-Kincaid use sentence length and syllables per word. Fog and SMOG use words with three or more syllables. SMOG extrapolates to 30 sentences and is less reliable on short samples. Coleman-Liau counts letters, while ARI includes digits too. Total characters count Unicode scalar values including whitespace. Reading time assumes 200 words per minute. Scores are unbounded formula results rounded to one decimal, so very short or dense passages can produce negative grades or ease outside 0–100.

## Privacy and deployment

The build embeds the WASM bytes in app.js and derives the displayed digest from the same file. No service worker is installed. Once open, the tab works offline. Refreshing offline may require a connection. The page does not persist input. Copy results writes a summary to the clipboard only on request.

The Pages workflow publishes dist/ on main pushes or manual dispatch. Hosts supporting _headers apply the HTTP rules. The HTML meta policy also enforces CSP on GitHub Pages. Hosting and DNS configuration are separate.
