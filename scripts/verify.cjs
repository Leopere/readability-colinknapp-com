const { chromium } = require("playwright");
const { readFileSync, mkdirSync } = require("node:fs");
const { createServer } = require("node:http");
const { createHash } = require("node:crypto");
const assert = require("node:assert/strict");
const path = require("node:path");
const shots = path.join(require("node:os").homedir(), "job/shots");
mkdirSync(shots, { recursive: true });
process.chdir(path.join(__dirname, "../dist"));
const read = (file) => readFileSync(file, "utf8");
const headers = Object.fromEntries(
  read("_headers")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) =>
      line
        .trim()
        .split(/: (.*)/)
        .slice(0, 2),
    ),
);
const csp = headers["Content-Security-Policy"];
assert.equal(
  csp,
  "default-src 'self'; script-src 'self' https://bzrcdn.openai.com 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src https://bzr.openai.com; img-src 'self' https://bzr.openai.com data:; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none';",
);
const wasm = readFileSync("readability_wasm_bg.wasm");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const mime = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  svg: "image/svg+xml",
  wasm: "application/wasm",
};
const server = createServer((req, res) => {
  const file = req.url === "/" ? "index.html" : path.basename(req.url);
  try {
    const data = readFileSync(file);
    res.writeHead(200, {
      ...headers,
      "Content-Type": mime[file.split(".").pop()],
    });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
async function run() {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
      viewport: { width: 1280, height: 960 },
    });
    const page = await context.newPage();
    const errors = [],
      requests = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    context.on("request", (req) => requests.push(req.url()));
    await page.addInitScript(() => {
      window.violations = [];
      document.addEventListener("securitypolicyviolation", (e) =>
        violations.push(e.violatedDirective),
      );
      window.calls = 0;
      const Native = WebAssembly.Module;
      WebAssembly.Module = new Proxy(Native, {
        construct(target, args) {
          window.binary = Array.from(args[0]);
          return new target(...args);
        },
      });
      WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
        construct(target, args) {
          const instance = new target(...args);
          const exports = { ...instance.exports };
          const scan = exports.scan;
          if (typeof scan !== "function") throw Error("Missing WASM scan");
          exports.scan = (...args) => {
            window.calls++;
            return scan(...args);
          };
          return { exports };
        },
      });
    });
    const response = await page.goto(
      "http://127.0.0.1:" + server.address().port,
    );
    assert.equal(response.headers()["content-security-policy"], csp);
    assert.equal(
      await page.locator("meta[http-equiv]").getAttribute("content"),
      csp,
    );
    assert.deepEqual(errors, []);
    assert.equal(await page.textContent("#hash"), digest(wasm));
    assert.ok(
      (await page.textContent(".engine")).includes(wasm.length + " bytes"),
    );
    assert.equal(
      digest(Buffer.from(await page.evaluate(() => binary))),
      digest(wasm),
    );
    console.log(browser.version(), wasm.length, digest(wasm), requests);
    await page.waitForTimeout(150);
    requests.length = 0;
    let previous = 0;
    async function check(label, w, s, y, p, a) {
      const calls = await page.evaluate(() => window.calls);
      assert.ok(calls > previous);
      previous = calls;
      const scores = await page.locator("article b").allTextContents();
      console.log(label, scores, await page.textContent("#compute"));
      assert.deepEqual(
        scores,
        [
          206.835 - (1.015 * w) / s - (84.6 * y) / w,
          (0.39 * w) / s + (11.8 * y) / w - 15.59,
          0.4 * (w / s + (100 * p) / w),
          1.043 * Math.sqrt((p * 30) / s) + 3.1291,
          0.0588 * ((100 * a) / w) - 0.296 * ((100 * s) / w) - 15.8,
          (4.71 * a) / w + (0.5 * w) / s - 21.43,
        ].map((n) => n.toFixed(1)),
      );
      assert.deepEqual(
        (await page.locator("dd").allTextContents()).slice(0, 5).map(Number),
        [w, s, y, p, a],
      );
    }
    await check("Simple", 57, 6, 67, 0, 225);
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 960 });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({
        path: shots + "/" + width + ".png",
        fullPage: true,
      });
    }
    await page.click("text=News");
    await check("News", 61, 4, 83, 4, 263);
    await page.click("text=Academic");
    await check("Academic", 48, 3, 109, 17, 319);
    await page.click("#copy");
    await page.waitForSelector("text=Copied!");
    assert.ok(
      (await page.evaluate(() => navigator.clipboard.readText())).includes(
        "SMOG Index: 16.7",
      ),
    );
    await page.click("#clear");
    assert.equal(await page.inputValue("#input"), "");
    await page.keyboard.type("The cat sat.");
    await check("type", 3, 1, 3, 0, 9);
    await page.keyboard.press("Control+a");
    await page.evaluate(() =>
      navigator.clipboard.writeText(
        "The quick brown fox jumps over the lazy dog.",
      ),
    );
    await page.keyboard.press("Control+v");
    await check("paste", 9, 1, 11, 0, 35);
    await context.setOffline(true);
    await page.fill("#input", "Animals run. ".repeat(1000));
    await check("offline", 2000, 1000, 4000, 1000, 10000);
    assert.match(await page.textContent("#compute"), /^[1-9]\d* µs$/);
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => window.violations), []);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.log(
      "PASS: 0 console errors, page errors, CSP violations or interaction requests;",
      previous,
      "WASM calls",
    );
  } finally {
    await browser.close();
  }
}
server.listen(0, "127.0.0.1", () =>
  run()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => server.close()),
);
