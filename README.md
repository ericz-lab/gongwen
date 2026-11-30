# Official Documents（公文写作）

Pick a kind of Chinese official document, give the facts, and an agent writes it in the proper form, ready to download as a Word file.

选一种公文文种，填上事实，智能体按规范格式写成公文，可以下载成 Word 文件。

An app for [ai-space](https://github.com/ericz-lab/ai-space): an open-source agent skill with a page, so the work happens in a window instead of a terminal.

## Skill source

This app is built on work by other people. The skill is theirs; this repository adds the page and the server around it.

| Skill | Author | Licence | Commit used | Where it is here | Changes |
| --- | --- | --- | --- | --- | --- |
| [official-document-skill](https://github.com/Liuxiangjian-ai/official-document-skill) | Liuxiangjian-ai | MIT | `cbe5f8c` | skills/official-document-skill/ | unchanged copy |

The upstream licence file is kept with each copy. Every AI capability (the agent, text, pictures, speech) goes through the Space's own interfaces; the app holds no model key.

## Install

```sh
space app install gongwen
```

or from the app catalog in the Space's panel.

## What it needs

An agent runtime on the Space (Claude Code or Codex). A draft must be checked by a person before it is issued.

## Develop

`AGENTS.md` describes the files, the data layout and the checks. `bun test` runs the tests.

## Licence

MIT. See `LICENSE`.
