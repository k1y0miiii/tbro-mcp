#!/usr/bin/env node
/**
 * glyph-mcp — MCP-сервер, отдающий веб-поиск и фетч страниц как ЧИСТЫЙ ТЕКСТ,
 * рендеря их через TUI-браузер `glyph` (движок Mojeek, без капчи/JS/рекламы).
 *
 * Зачем: экономия токенов. Вывод — плоский текст без HTML/навигации; модель может
 * грепать/резать его. Эвристика выбора зашита в описания тулзов: для статики и
 * текстового поиска — этот сервер; для JS-тяжёлых/динамических страниц модель
 * сама возьмёт встроенный web fetch.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";

const execFileAsync = promisify(execFile);

/** Путь к бинарнику glyph (можно переопределить переменной GLYPH_BIN). */
const GLYPH_BIN = process.env.GLYPH_BIN || "glyph";
/** PATH с добавленным cargo-bin (glyph обычно ставится в ~/.cargo/bin). */
const PATH_WITH_CARGO = `${os.homedir()}/.cargo/bin:${process.env.PATH ?? ""}`;
const DEFAULT_MAX = 8000;

/** Запустить glyph с аргументами (без shell — без инъекций). */
async function runGlyph(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(GLYPH_BIN, args, {
    env: { ...process.env, PATH: PATH_WITH_CARGO },
    maxBuffer: 8 * 1024 * 1024,
    timeout: 30_000,
  });
  return stdout;
}

/** Обрезать текст до лимита символов с пометкой. */
function cap(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n…[обрезано до ${max} символов — сузь запрос или подними max_chars]`;
}

/** Срезать «хром» страницы результатов glyph (оставить сами результаты). */
function cleanSearch(dump: string): string {
  const lines = dump.split("\n");
  const idx = lines.findIndex((l) => /^Results\s+\d/i.test(l.trim()));
  const body = idx >= 0 ? lines.slice(idx) : lines;
  return body.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Понятное сообщение об ошибке glyph. */
function glyphError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/ENOENT/.test(msg)) {
    return "glyph не найден на PATH. Установи glyph (`cargo install --locked --path crates/app` в репозитории glyph) или задай путь через переменную окружения GLYPH_BIN.";
  }
  return `Ошибка glyph: ${msg}`;
}

const server = new McpServer({ name: "glyph-mcp", version: "0.1.0" });

server.registerTool(
  "web_search",
  {
    title: "Веб-поиск (glyph)",
    description:
      "Поиск в вебе с выдачей ПЛОСКИМ ТЕКСТОМ через браузер glyph (движок Mojeek — без капчи, без JS, без рекламы). Экономит токены: чистый текст, без HTML. Предпочитай для общих/текстовых/документационных запросов. Для real-time, JS-рендеренной или платной выдачи используй встроенный веб-поиск.",
    inputSchema: {
      query: z.string().min(1).describe("Поисковый запрос"),
      max_chars: z
        .number()
        .int()
        .positive()
        .optional()
        .describe(`Лимит символов в ответе (по умолчанию ${DEFAULT_MAX})`),
    },
  },
  async ({ query, max_chars }) => {
    try {
      const dump = await runGlyph(["--dump", query]);
      return {
        content: [
          { type: "text" as const, text: cap(cleanSearch(dump), max_chars ?? DEFAULT_MAX) },
        ],
      };
    } catch (e) {
      return { content: [{ type: "text" as const, text: glyphError(e) }], isError: true };
    }
  },
);

server.registerTool(
  "web_fetch",
  {
    title: "Веб-фетч (glyph)",
    description:
      "Загрузить URL как чистый ПЛОСКИЙ ТЕКСТ через браузер glyph (срезает HTML/JS/навигацию/рекламу). Токеноэкономно для статей, документации, блогов и прочих статических/текстовых страниц. НЕ подходит для JS-тяжёлых SPA и динамических дашбордов (вернёт мало) — там используй встроенный веб-фетч.",
    inputSchema: {
      url: z.string().url().describe("Абсолютный http(s) URL"),
      max_chars: z
        .number()
        .int()
        .positive()
        .optional()
        .describe(`Лимит символов в ответе (по умолчанию ${DEFAULT_MAX})`),
    },
  },
  async ({ url, max_chars }) => {
    try {
      const dump = await runGlyph(["--dump", url]);
      const text = dump.replace(/\n{3,}/g, "\n\n").trim();
      return {
        content: [{ type: "text" as const, text: cap(text, max_chars ?? DEFAULT_MAX) }],
      };
    } catch (e) {
      return { content: [{ type: "text" as const, text: glyphError(e) }], isError: true };
    }
  },
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stderr — чтобы не мешать stdio-протоколу на stdout.
  console.error("glyph-mcp запущен (stdio). Тулзы: web_search, web_fetch.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
