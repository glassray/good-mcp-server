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

Most MCP servers work when a person tries them and fail when an agent does. The instructions are
longer than the client shows, so the rules at the end never arrive. Tools, arguments and results
use different words for one thing. A rule is written in the instructions and enforced nowhere.
Give this skill to your coding agent and it does three things.

1. It audits the server. It reads what the server really sends (instructions and tool list) and
   the code behind it, checks 22 items, and reports each as ok, partial or missing, with the file
   and line.
2. It fixes what the audit finds, one item at a time, and names every breaking change first.
3. It tests the result with fresh agents: what does an agent that knows nothing else do with
   these instructions and tools?

The rules apply to any MCP server in any language. The examples are TypeScript with the official
MCP SDK.

## Before and after

[`examples/before.ts`](examples/before.ts) is a helpdesk server with eight tools, the way a first
version usually looks. It works. Asked to "Audit the MCP server in examples/before.ts", Claude
Code with this skill finds 17 of the 22 items missing and 3 partial (2 do not apply). The
animation at the top of this page is that run, with the evidence shortened to fit; the
[full report](examples/audit-before.md) is its output as written. Four of its rows, shortened:

| # | Item | Status | What it found |
| --- | --- | --- | --- |
| 1 | Instructions fit in what the client shows | missing | 4,334 characters as sent; Claude Code cuts at 4,096, in the middle of "NEVER refund more" |
| 12 | Spending and deleting preview first | missing | `refund_order` and `delete_customer` act on the first call |
| 14 | A guard covers everything the caller can reach | missing | A search for "lawsuit" returns `{total: 1, rows: []}`, and reading the restricted case returns its whole record inside the error message |
| 17 | A tool does what it says, and only that | missing | `delete_customer` with an id that does not exist deletes the last customer in the list and reports success |

OpenAI Codex, given the same skill and the same request, reports the same problems and the same
three fixes first (the wrong-customer delete, the restricted case, the missing previews). It
grades more rows as partial where Claude Code says missing: 9 missing and 11 partial
([its report](examples/audit-before-codex.md)). The labels differ; the evidence does not.

[`examples/after.ts`](examples/after.ts) is the same server after Fix mode: same data, same jobs.
A strict audit of it, told to try to get around its guards, has 17 items ok, 3 partial and none
missing ([full report](examples/audit-after.md)). The three partial items are left as they are:
a long case shows only its 20 newest notes, a removed tool's error does not name its replacement,
and refusing to delete a customer who has a restricted case tells the caller that customer is
special. [`examples/check.ts`](examples/check.ts) holds the fixed server to the checklist with
about forty assertions, run against it the way a client would.

Getting there took three rounds. The first "fixed" version still let a delete remove a restricted
case and let one yes confirm two refunds; a strict audit by a second agent found both. That is
the skill's own rule for guards: have a second reader look for a way around them.

### What a fresh agent does with each

The same request, given to fresh agents with nothing but what a client would show them
([briefs and answers](examples/agent-test/results.md); one run per model, so a smoke test):

| Server | Model | First call | Asking before a refund |
| --- | --- | --- | --- |
| before | Claude Sonnet | `set_workspace` | worked it out; "the one rule that could limit refunds is cut off" |
| before | Claude Haiku | `set_workspace` | guessed; "the sentence cuts off there" |
| after | Claude Sonnet | `get_skill` | quotes the rule |
| after | Claude Haiku | `get_skill` | quotes the rule |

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
