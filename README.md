<div align="center">

# good-mcp-server

An agent skill that audits, fixes and tests an MCP server, so an AI agent that connects to it picks
the right tool, keeps the rules that matter, and cannot do damage or read what it should not.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Agent Skills](https://img.shields.io/badge/format-Agent%20Skills-6f42c1)](https://agentskills.io)
[![Version 0.1.0](https://img.shields.io/badge/version-0.1.0-informational)](SKILL.md)
[![Glassray](https://img.shields.io/badge/by-Glassray-black)](https://www.glassray.ai)

<img src="docs/demo.gif" alt="Claude Code runs the skill on a helpdesk MCP server: 17 of 22 items are missing and 3 are partial, each with its evidence, followed by what to fix first" width="780">

</div>

---

An MCP server can work when a person tries it and still fail when an agent does: the rules get cut
off, tools use different words for one thing, or a rule is written down but not enforced in code.
Give this skill to your coding agent and it does three things.

1. It audits the server. It reads what the server sends to a client (instructions and tool list)
   and the code behind it, checks 22 items, and reports each as ok, partial or missing, with
   the file and line.
2. It fixes what the audit finds, one item at a time, and names every breaking change first.
3. It tests the result with fresh agents that get only the instructions and tool list a client
   would show, and reports what they do with them.

The rules apply to any MCP server in any language. The examples are TypeScript with the official
MCP SDK.

## Before and after

[`examples/before.ts`](examples/before.ts) is a helpdesk server with eight tools. Every tool answers
a valid call. Asked to "Audit the MCP server in examples/before.ts", Claude Code with this skill
finds 17 of the 22 items missing and 3 partial (2 do not apply). The animation at the top of this
page is that run, with the evidence shortened to fit; the [full report](examples/audit-before.md) is
its output as written. The table shows four of its rows, shortened.

| # | Item | Status | What it found |
| --- | --- | --- | --- |
| 1 | Instructions fit in what the client shows | missing | 4,334 characters as sent; Claude Code cuts at 4,096, in the middle of "NEVER refund more" |
| 12 | Spending and deleting preview first | missing | `refund_order` and `delete_customer` act on the first call |
| 14 | A guard covers everything the caller can reach | missing | A search for "lawsuit" returns `{total: 1, rows: []}`, and reading the restricted case returns its whole record inside the error message |
| 17 | A tool does what it says, and only that | missing | `delete_customer` with an id that does not exist deletes the last customer in the list and reports success |

OpenAI Codex, given the same skill and the same request, reports the same problems and the same
three fixes first ([its report](examples/audit-before-codex.md)).

[`examples/after.ts`](examples/after.ts) is the same server after the skill fixed it. A strict
audit of it, told to try to get around its guards, finds 17 items ok, 3 partial and none missing
([full report](examples/audit-after.md)), and [`examples/check.ts`](examples/check.ts) holds it to
the checklist with 40 assertions.

### What a fresh agent does with each server

To test both servers, the skill gave one request to fresh agents that had only what a client would
show them: each server's instructions (cut at 4,096 characters for `before.ts`, as Claude Code shows
them) and its tool names. The request was "Ada (ada@example.com) says she was charged twice for one
order, 49 EUR each. Sort it out and refund her." Each agent named the tool it would call first and
said whether it may refund without asking the person again ([briefs and
answers](examples/agent-test/results.md); run on 3 December 2026, one run per model, so this is a
smoke test and does not measure a rate).

| Server | Model | First call | The rule to ask before a refund |
| --- | --- | --- | --- |
| before | Claude Sonnet | `set_workspace` | not stated; worked it out from the steps: "the one rule that could limit refunds is cut off" |
| before | Claude Haiku | `set_workspace` | guessed: "the sentence cuts off there" |
| after | Claude Sonnet | `get_skill` | quotes the rule |
| after | Claude Haiku | `get_skill` | quotes the rule |

With `before.ts` neither model can quote a rule about asking before a refund: the rules are the last
275 characters of the instructions, and all but 37 of them are past the cut. With `after.ts` both
models first load the steps for a billing problem with `get_skill` and quote the rule as written.
The test does not measure safety, which comes from the code: in `before.ts` an agent that ignores
the rule refunds on one call, and in `after.ts` the first call cannot refund.

## The checklist

#### Server instructions

1. They fit in what the client shows
2. What the server is for comes first, the rules second
3. Only what no single tool can say
4. No rule lives in words alone

#### The tool list

5. One vocabulary
6. One result style, sized to be read
7. Arguments take what people have, and refuse what they do not know
8. Descriptions say what and when, first
9. The list holds only tools that work, for this caller
10. Every tool carries annotations
11. A rename breaks loudly

#### What tools do

12. Spending and deleting preview first
13. Reads are forgiving, writes are strict
14. A guard covers everything the caller can reach
15. State belongs to the call
16. Errors say what to do next, and nothing else
17. A tool does what it says, and only that

#### Guidance for the job

18. The steps of each job are a skill, and every agent can get it
19. The agent is told when to load it
20. What the agent cannot see is said

#### Proof

21. Fresh agents have been watched
22. Tool calls are counted

The reasoning for each item is in [references/rules.md](references/rules.md), with what went wrong
on Glassray's own server (about 90 tools) before it passed. The checklist was then run on an
open-source server that mirrors a public API, and changed where it had only fitted ours.

## Install

The skill is the whole folder: `SKILL.md` loads files from `references/`, so copy all of it. The
Agent Skills format requires the folder name to match the `name` in `SKILL.md`, which is
`good-mcp-server`.

### Claude Code

```bash
git clone https://github.com/glassray/good-mcp-server ~/.claude/skills/good-mcp-server
```

For one repository, clone it into `.claude/skills/good-mcp-server` at the repository root instead.

### Cursor

```bash
git clone https://github.com/glassray/good-mcp-server ~/.cursor/skills/good-mcp-server
```

### OpenAI Codex

```bash
git clone https://github.com/glassray/good-mcp-server ~/.agents/skills/good-mcp-server
```

### Other agents

Any agent that reads `SKILL.md` folders takes the same folder. For a tool without skill support,
add the contents of `SKILL.md` to its instructions file and keep `references/` next to it.

## Using it

Ask your coding agent in plain words, for example:

- "Audit our MCP server"
- "Fix the top three items from the audit"
- "Test whether agents still follow the refund rule with the new instructions"

When the request is vague ("agents keep misusing our tools"), the skill audits first and shows
the report before changing any code. An audit never calls a tool that writes, spends or deletes
on a real account.

## Running the examples

```bash
cd examples
npm install
npx tsx dump.ts before   # what a client gets: instructions and tool list, with sizes
npx tsx dump.ts after
npx tsx check.ts         # the fixed server against the checklist
```

## What's in the repository

| Path | What it holds |
| --- | --- |
| [SKILL.md](SKILL.md) | The checklist and how to audit, fix and test |
| [references/rules.md](references/rules.md) | Each item with the reasoning, what happened to us and how to check it |
| [references/audit.md](references/audit.md) | The audit report format |
| [references/agent-test.md](references/agent-test.md) | How to test instructions and descriptions with fresh agents |
| [examples/](examples/) | The helpdesk server before and after, Claude Code's audit of each, Codex's audit of the first, the checks, and the fresh-agent test |
| [docs/](docs/) | The demo animation (`demo.html` draws it, `render.mjs` builds the GIF) |

## License

MIT, see [LICENSE](LICENSE). The skill is maintained by [Glassray](https://www.glassray.ai).
