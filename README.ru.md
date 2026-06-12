# glyph-mcp

[English](README.md) · **Русский**

MCP-сервер, который даёт Claude два веб-инструмента — `web_search` и `web_fetch`, —
возвращающих готовый текст вместо HTML. Страницы рендерит терминальный браузер
[glyph](https://github.com/k1y0miiii/glyph). Смысл — тратить меньше токенов на
веб-запросы.

У Claude и так есть веб-инструменты, зачем тогда этот? По двум причинам. glyph
оставляет от страницы только читаемый текст — без разметки, скриптов, навигации
и рекламы, — и результат достаточно простой, чтобы прогнать его через grep или
подрезать ещё до того, как он попадёт в модель. Для поиска выходит примерно в 8
раз меньше токенов.

![токены на поиск](docs/tokens.png)

Расплата — JavaScript: его нет. SPA и динамические дашборды вернутся почти
пустыми, поэтому в описаниях инструментов прямо сказано использовать встроенный
фетч для таких страниц. А статика, документация, статьи и обычный поиск — то,
где это окупается.

## Требования

- `glyph` на PATH (или путь в `GLYPH_BIN`). Поставить из репозитория glyph:
  `cargo install --locked --path crates/app` — попадёт в `~/.cargo/bin`.
- Node 18 или новее.

## Подключение к Claude Code

Опубликован в npm как [`@k1y0mi/glyph-mcp`](https://www.npmjs.com/package/@k1y0mi/glyph-mcp),
сборка не нужна — запускается через `npx`:

```
claude mcp add glyph -e GLYPH_BIN=$HOME/.cargo/bin/glyph -- npx -y @k1y0mi/glyph-mcp
```

Перезапусти Claude Code — появятся оба инструмента. Если хочется руками, добавь в
`.mcp.json` (в проекте) или `~/.claude.json`:

```json
{
  "mcpServers": {
    "glyph": {
      "command": "npx",
      "args": ["-y", "@k1y0mi/glyph-mcp"],
      "env": { "GLYPH_BIN": "/Users/you/.cargo/bin/glyph" }
    }
  }
}
```

## Сборка из исходников

Если хочется запускать из чекаута, а не из npm:

```
npm install
npm run build
claude mcp add glyph -e GLYPH_BIN=$HOME/.cargo/bin/glyph -- node /абсолютный/путь/glyph-mcp/build/index.js
```

## Инструменты

- `web_search(query, max_chars?)` — поиск, результаты текстом.
- `web_fetch(url, max_chars?)` — одна страница текстом.

`max_chars` ограничивает ответ (по умолчанию 8000). `GLYPH_BIN` — путь к бинарнику,
если его нет на PATH.

## Заметки

Аргументы уходят в glyph через `execFile`, без shell — внедрять нечего. У каждого
вызова таймаут 30 секунд. `test/smoke.mjs` поднимает сервер по stdio и дёргает
оба инструмента: `node test/smoke.mjs` после сборки.

## Лицензия

MIT.
