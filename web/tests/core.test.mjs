import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";

// Compile the actual TS modules in memory, keeping provider calls deterministic.
const nativeRequire = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "..");
function loadModule(relative, globals = {}, cache = new Map()) {
  const path = resolve(root, relative);
  if (cache.has(path)) return cache.get(path);
  const module = { exports: {} };
  cache.set(path, module.exports);
  const source = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const require = (id) =>
    id.startsWith("@/")
      ? loadModule(id.slice(2) + ".ts", globals, cache)
      : id.startsWith(".")
        ? loadModule(resolve(dirname(path), id) + ".ts", globals, cache)
        : nativeRequire(id);
  vm.runInNewContext(
    source,
    {
      module,
      exports: module.exports,
      require,
      process: { env: {} },
      fetch,
      Response,
      Request,
      URL,
      ReadableStream,
      TextEncoder,
      AbortController,
      setTimeout,
      clearTimeout,
      crypto,
      ...globals,
    },
    { filename: path },
  );
  return module.exports;
}
const html =
  "<!DOCTYPE html><html><head><title>test</title></head><body><button>测试</button></body></html>";
const withSummary = (document, summary) =>
  document.replace("<head>", `<head>\n<!-- ATOMS_CHANGES: ${summary} -->`);

test("HTML validation rejects incomplete documents and remote scripts", () => {
  const { validateHtml } = loadModule("lib/generator.ts");
  assert.equal(validateHtml("```html\n" + html + "\n```"), html);
  assert.throws(() => validateHtml("<div>broken</div>"));
  assert.throws(() =>
    validateHtml(
      html.replace(
        "</body>",
        '<script src="https://example.com/a.js"></script></body>',
      ),
    ),
  );
});

test("agent generates a plan and code, passing current code into both calls", async () => {
  const requests = [];
  const updatedHtml = html.replace("</body>", '<p id="count">0</p></body>');
  const summary = { description: "在按钮下显示点击次数。", tryIt: "点击按钮查看次数。" };
  const { generate } = loadModule("lib/generator.ts", {
    process: {
      env: {
        MODEL_API_KEY: "test-key",
        MODEL_BASE_URL: "https://provider.test/v1",
        MODEL_NAME: "test-model",
      },
    },
    fetch: async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: requests.length === 1
                ? '["保留按钮","新增计数"]'
                : `生成结果\n\`\`\`html\n${withSummary(updatedHtml, JSON.stringify(summary))}\n\`\`\`\n完成。`,
            },
          },
        ],
      });
    },
  });
  const events = [];
  await generate("新增计数", html, new AbortController().signal, (event) =>
    events.push(event),
  );
  assert.deepEqual(
    events.map((e) => e.type),
    ["stage", "plan", "stage", "stage", "result"],
  );
  assert.equal(events.at(-1).code, updatedHtml);
  assert.equal(events.at(-1).summary.description, summary.description);
  assert.equal(events.at(-1).summary.tryIt, summary.tryIt);
  assert.equal(requests.length, 2);
  assert.ok(requests.every((r) => r.body.messages[1].content.includes(html)));
  assert.equal(requests[0].url, "https://provider.test/v1/chat/completions");
});

test("the agent can summarize validated HTML when the inline comment is missing", async () => {
  const updatedHtml = html
    .replace("</head>", "<style>/* stylesheet */</style></head>")
    .replace("测试", "搜索书籍");
  const requests = [];
  const summary = { description: "在工具栏增加搜索按钮。", tryIt: "点击搜索书籍。" };
  const { generate } = loadModule("lib/generator.ts", {
    process: { env: { MODEL_API_KEY: "test" } },
    fetch: async (_url, options) => {
      requests.push(JSON.parse(options.body));
      const content = ['["编辑按钮"]', updatedHtml, `\`\`\`json\n${JSON.stringify(summary)}\n\`\`\``];
      return Response.json({ choices: [{ message: { content: content[requests.length - 1] } }] });
    },
  });
  const events = [];
  await generate("编辑按钮", html, new AbortController().signal, (event) => events.push(event));
  const result = events.at(-1);
  assert.equal(result.code, updatedHtml);
  assert.equal(result.summary.description, summary.description);
  assert.equal(result.summary.tryIt, summary.tryIt);
  assert.equal(requests.length, 3);
  assert.equal(requests[2].max_tokens, 400);
  const evidence = requests[2].messages[1].content;
  assert.match(evidence, /<button>测试<\/button>/);
  assert.match(evidence, /<button>搜索书籍<\/button>/);
  assert.doesNotMatch(evidence, /stylesheet/);
});

test("failed or malformed fallback summaries leave valid HTML available and identical HTML skips the fallback", async () => {
  const updatedHtml = html.replace("测试", "修改后的按钮");
  const validSummary = '{"description":"更新了按钮。","tryIt":"点击按钮。"}';
  const cases = [
    [updatedHtml, updatedHtml, new Response("unavailable", { status: 503 })],
    [withSummary(updatedHtml, "{broken"), updatedHtml, Response.json({
      choices: [{ message: { content: '{"description":"改动","tryIt":[]}' } }],
    })],
    [withSummary(html, validSummary), html, null],
  ];
  for (const [output, expected, fallbackResponse] of cases) {
    let count = 0;
    const { generate } = loadModule("lib/generator.ts", {
      process: { env: { MODEL_API_KEY: "test" } },
      fetch: async () => {
        if (++count === 3) return fallbackResponse;
        return Response.json({ choices: [{ message: { content: count === 1 ? '["编辑按钮"]' : output } }] });
      },
    });
    const events = [];
    await generate("编辑按钮", html, new AbortController().signal, (event) =>
      events.push(event),
    );
    const result = events.at(-1);
    assert.equal(result.type, "result");
    assert.equal(result.code, expected);
    assert.equal(result.summary, undefined);
    assert.equal(count, fallbackResponse ? 3 : 2);
  }
});

test("summary timeout retains the app, while request cancellation prevents a result", async () => {
  for (const cancelParent of [false, true]) {
    let count = 0;
    let summaryTimeout = 0;
    const controller = new AbortController();
    const { generate } = loadModule("lib/generator.ts", {
      process: { env: { MODEL_API_KEY: "test" } },
      setTimeout(callback, delay) {
        summaryTimeout = delay;
        return setTimeout(callback, 0);
      },
      fetch: async (_url, { signal }) => {
        if (++count === 3) {
          return new Promise((_, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason), { once: true });
            if (cancelParent) controller.abort();
          });
        }
        return Response.json({ choices: [{ message: { content: count === 1 ? '["实现按钮"]' : html } }] });
      },
    });
    const events = [];
    const generation = generate("实现按钮", "", controller.signal, (event) => events.push(event));
    if (cancelParent) {
      await assert.rejects(generation, { name: "AbortError" });
      assert.ok(!events.some((event) => event.type === "result"));
    } else {
      await generation;
      assert.equal(events.at(-1).code, html);
      assert.equal(events.at(-1).summary, undefined);
    }
    assert.equal(summaryTimeout, 14_000);
  }
});

test("provider errors and truncation never produce a success result", async () => {
  for (const response of [
    new Response("denied", { status: 401 }),
    Response.json({
      choices: [{ finish_reason: "length", message: { content: html } }],
    }),
  ]) {
    const { generate } = loadModule("lib/generator.ts", {
      process: { env: { MODEL_API_KEY: "test" } },
      fetch: async () => response,
    });
    const events = [];
    await assert.rejects(
      generate("test", "", new AbortController().signal, (e) => events.push(e)),
    );
    assert.ok(!events.some((e) => e.type === "result"));
  }
});

test("API checks input, origin, configuration, and streams real agent events", async () => {
  const { POST } = loadModule("app/api/generate/route.ts");
  const request = (body, origin = "http://localhost", headers = {}) =>
    new Request("http://localhost/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin, ...headers },
      body: JSON.stringify(body),
    });
  assert.equal(
    (await POST(request({ prompt: "hello", code: "" }, "https://other.test")))
      .status,
    403,
  );
  assert.equal((await POST(request({ prompt: "", code: "" }))).status, 400);
  assert.equal((await POST(request(null))).status, 400);
  assert.equal(
    (await POST(request({ prompt: "hello", code: "" }))).status,
    503,
  );
  const proxyHeaders = { host: "demo.ngrok-free.dev", "x-forwarded-proto": "https" };
  assert.equal(
    (await POST(request({ prompt: "hello", code: "" }, "https://demo.ngrok-free.dev", proxyHeaders))).status,
    503,
  );
  assert.equal(
    (await POST(request({ prompt: "hello", code: "" }, "https://other.test", { ...proxyHeaders, "x-forwarded-host": "other.test" }))).status,
    403,
  );
  let count = 0;
  const configured = loadModule("app/api/generate/route.ts", {
    process: { env: { MODEL_API_KEY: "test" } },
    fetch: async () =>
      Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: ++count === 1 ? '["实现按钮"]' : html },
          },
        ],
      }),
  });
  const response = await configured.POST(
    request({ prompt: "hello", code: "" }),
  );
  const events = (await response.text()).trim().split("\n").map(JSON.parse);
  assert.equal(events.at(-1).type, "result");
});

test("sandbox storage bridge restores and persists data, escaping HTML payloads", () => {
  const { previewDocument } = loadModule("lib/preview.ts");
  const source = previewDocument(
    html,
    { key: "</script><script>bad()</script>" },
    "test-channel",
  );
  assert.ok(source.includes("connect-src 'none'"));
  const bridge = source.match(/<script>([\s\S]*?)<\/script>/)[1];
  const messages = [];
  const window = {};
  vm.runInNewContext(bridge, {
    window,
    parent: { postMessage: (message) => messages.push(message) },
    addEventListener() {},
  });
  assert.equal(
    window.localStorage.getItem("key"),
    "</script><script>bad()</script>",
  );
  window.localStorage.setItem("count", 2);
  assert.equal(messages[0].channel, "test-channel");
  assert.equal(messages[0].value.count, "2");
  assert.throws(() => window.localStorage.setItem("huge", "x".repeat(100_001)));
});
