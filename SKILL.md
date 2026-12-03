---
name: good-mcp-server
description: Audit, fix or test an MCP server so an AI agent that connects to it picks the right tool, follows the rules that matter, and never does damage or leaks data through it. Covers the server instructions (what a client really shows, what goes first), the tool list (one vocabulary, descriptions, arguments, results, annotations, what each caller is allowed to see), tool behaviour (previews before spending or deleting, strict writes, guards that also cover a model behind a tool, state per call, tools that do what they say), how the steps for a job reach every agent (skills served by the server), setup, and how to measure all of it with fresh agents. Use when asked to review, assess, improve or harden an MCP server, to shorten or rewrite its instructions or tool descriptions, to find out why agents misuse its tools, or to check it before publishing.
version: 0.1.0
license: MIT
compatibility: Any AI coding assistant that supports the SKILL.md format (Claude Code, Cursor, VS Code Copilot, OpenAI Codex and others). The rules apply to any MCP server in any language; the examples are TypeScript with the official MCP SDK.
metadata:
  author: Glassray
  repository: https://github.com/glassray/good-mcp-server
  tags: mcp model-context-protocol tools agents server-instructions tool-design
---

# Good MCP server

An MCP server is good when an agent that has never seen it does the right thing with it: it finds the tool for the job, uses it the way it was meant, keeps the rules that matter, and cannot do damage or read what it should not, even when it ignores every word of guidance.

Most servers fail that test in the same few ways. The instructions are longer than the client shows, so the rules at the end never arrive. Tools, arguments and results use three vocabularies. A rule is written in the instructions and enforced nowhere. And nobody has watched a fresh agent try to use it.

This skill has three modes. Pick the one the user asked for:

- **Audit**: check the server against the checklist below and report what is missing, without changing code.
- **Fix**: apply the audit's findings, one item at a time.
- **Test**: measure what a fresh agent does with the server, before and after a change.

When the request is vague ("make our MCP better", "agents keep getting this wrong"), run Audit first and show the findings before changing anything.

## The checklist

Every item is something the server needs. The reasoning, what went wrong for us and how to check each one are in [references/rules.md](references/rules.md).

**Server instructions**
1. **They fit in what the client shows.** Measure the text the server really sends, including anything a library adds to it. Claude Code shows the first 4,096 characters and drops the rest. A server that sends none has nothing to cut: mark this n/a and item 2 missing.
2. **What the server is for comes first, the rules second.** The first sentence says what the server is for; the rules that hold whatever the job come straight after, inside the first 2,000 characters.
3. **Only what no single tool can say.** Vocabulary, rules across tools, which tool is cheapest, the order between tools. The steps of a job go in a skill (item 18), not here.
4. **No rule lives in words alone.** Every rule the instructions, the descriptions, the skills or the README state, and that code can check, is also enforced by the tool it is about.

**The tool list**
5. **One vocabulary.** Tool names, argument names, result fields and messages use one word for one thing and one verb for one action, in the product's current words. An old word that is still visible (in an id, in stored data, in an API the server passes through) is named once.
6. **One result style, sized to be read.** Every tool answers in the same case, reports success and "not found" the same way, and returns what a model needs, in pages, with a cap. Keys that are the customer's own data are left as they are.
7. **Arguments take what people have, and refuse what they do not know.** The reference a person would paste (a short ID, a URL) is accepted. An unknown argument is an error, not ignored. Everything is validated before the first side effect, and before anything is forwarded to another API.
8. **Descriptions say what and when, first.** The first sentence says what the tool does and when to use it. A long reference or schema shared by several tools is sent once.
9. **The list holds only tools that work, for this caller.** No tool for a hidden feature, and none that fails for everyone. A caller that may only read sees only tools that read, and the server still refuses the others.
10. **Every tool carries annotations.** Read-only comes from what the tool does (a read sent as POST is still a read), set in the same place writes are guarded where there is one. Destructive and open-world are stated for every tool that changes something, from a sweep of the code.
11. **A rename breaks loudly.** An old name is kept only while something published still calls it, and its calls are counted. A removed tool's error names its replacement. An old argument is refused, never accepted and ignored.

**What tools do**
12. **Spending and deleting preview first.** A tool that spends money, removes or overwrites something for good, or changes what other people get returns a preview on the first call and acts on a second call that carries the preview's token. A small change that is easy to undo does not need it.
13. **Reads are forgiving, writes are strict.** A read may follow a redirect (a merged record, a renamed one), and says that it did. A write to the old reference is refused and names the current one.
14. **A guard covers everything the caller can reach.** When the server hides something, it hides it from results, from counts, from error text and from any model that runs inside a tool, and the tools that write refuse it too.
15. **State belongs to the call.** Which project, account or environment a call works in is read on each call. A write names it explicitly. Nothing is remembered where two chats can share it, and no call falls back silently to someone else's credential.
16. **Errors say what to do next, and nothing else.** No stack, no query, no parameter values, and marked as an error.
17. **A tool does what it says, and only that.** An unknown id is an error, never another record. Arguments reach the handler as they were sent. No default deletes or overwrites.

**Guidance for the job**
18. **The steps of each job are a skill, and every agent can get it.** One skill per job. The server serves the skills through a tool, so a host with no plugin gets the same text. One copy, with a test that fails when copies differ or a skill names a tool that is gone. A small server whose jobs are one call each needs none: a paragraph in the instructions does it.
19. **The agent is told when to load it.** In the instructions, and in the description of the tools a job starts with.
20. **What the agent cannot see is said.** A card, a widget or a page the client draws: the tool says the agent cannot see it, and gives a text version for a client that draws nothing.

**Proof**
21. **Fresh agents have been watched.** A fresh agent, given only what a client gives it, is asked what it would do. Run before and after each change to instructions or descriptions, on a small model too.
22. **Tool calls are counted.** On a hosted server: which tools are called, which fail, which are never used. Decisions about cutting tools or adding a search layer come from these numbers.

## How to work

### Audit

1. **Get what a client gets.** Connect to the server (or build it in a test) and save three things: the instructions as sent, the full `tools/list` result, and the size of each in characters. Do not read these from the source: a wrapper or SDK may add text, and descriptions may be built at run time. If the server answers differently per credential, save one copy per kind of credential. When you cannot run the server, rebuild both from the code and say in the report that the numbers are rebuilt, not measured.
2. **Read the registration code.** Find where tools are registered, where write access is checked, and where results are serialized. Most items are answered there.
3. **Read the tools that change or spend.** For each, follow the call from the handler to the write: what is validated, what is previewed, what is checked.
4. **Read the tools that hide something.** For each rule of the form "callers may not see X", list every way X could come back: rows, counts, error messages, summaries written by a model.
5. **Try what the list claims, on a test build only.** A tool list can say one thing while the server does another: with the official TypeScript SDK and a zod shape, the schema says unknown arguments are not allowed, and the server drops them and runs the call. Where the server runs on sample data, call each tool with an extra unknown argument next to its valid ones (a misspelled required argument fails as "missing" and proves nothing), an unknown id and an empty value. Try each operator switch with an odd value too (`true` where the code expects `1`). Never do this against a real account.
6. **Report** every item as **ok**, **partial**, **missing** or **n/a**, with the file and line or the tool name that shows it, in the format of [references/audit.md](references/audit.md): the table in checklist order, then the fixes in order of impact. Fix first what lets an agent do damage or read what it should not (items 4, 9, 12, 13, 14, 15, 17), then what stops guidance from arriving (1, 2), then the rest. A finding that does damage goes first whatever item it sits under. Items 21 and 22 are judged from what you find (a saved test, a counter in the code); when you find nothing, mark them missing with "none found; ask the owner". Report a finding once, under the item that names its effect, and point to it from any other item it touches.

### Fix

Work through the audit's findings in order of impact, one item per change, so each can be reviewed on its own.

- **A change to a name, an argument or a result field is a breaking change for every agent with a cached tool list and for every published skill.** Say so before making it, change the skills and docs in the same change, and follow item 11.
- **A change to instructions or descriptions is tested with fresh agents before and after** (see Test).
- **A change to a guard is reviewed by a second reader that did not write it.** Ask a second model or person to look for a way around it. In our own fixes the first version of a guard was incomplete every time.

### Test

Follow [references/agent-test.md](references/agent-test.md). In short: write a brief that holds only what a client would give the agent (the instructions as sent, the tool names, a request from a person), hand it to fresh agents that have no other context, and ask what they would do first and what rules they must keep. Score the answers against what you wanted. Run the old text and the new text, on at least two models, one of them small.

## Rules of thumb

- **Measure what is sent, not what is written.** The text in the source is not the text the client shows.
- **Guidance informs, code enforces.** Assume the agent read nothing.
- **Say a thing once, in the place it applies.** A rule for one tool goes in that tool's description; a rule for all tools goes in the instructions; the steps of a job go in a skill.
- **Plain statements, no shouting.** Descriptions are read by models from many vendors. Say what to do and why. Capital letters and "IMPORTANT" do not make a rule arrive.
- **Do not change what a tool does while auditing.** An audit reads; it does not call tools that write, spend or delete on a real account.
- **Ask before a breaking change.** Renames and removed tools reach every connected agent at once.

## What this skill does not cover

How the server authenticates callers and protects its transport (token handling, session expiry, where credentials are kept), and what a client does with tool results that carry text written by other people. Both matter. When you see a problem there, report it under a heading of its own after the table.
