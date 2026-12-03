# Audit report format

Report every checklist item, in checklist order, as a table, then list the fixes in order of impact.

```markdown
## MCP server audit: <server name>

Read: <files read>; instructions as sent (<n> characters); tools/list (<n> tools, <n> bytes), as <which credential>; <measured from a running server | rebuilt from the code>; <what was called, and on what data>

| # | Item | Status | Evidence | What's wrong |
| --- | --- | --- | --- | --- |
| 1 | Instructions fit in what the client shows | missing | 16,480 characters as sent; `server/instructions.ts` | Everything after character 4,096 is dropped, including the publishing rule |
| 4 | No rule lives in words alone | partial | "wait for the person's yes": `tools/publish.ts:40` acts on the first call | An agent that skips the instructions publishes without asking |
| 7 | Arguments take what people have, refuse what they do not know | missing | `register.ts:22` builds a plain `z.object` | A misspelled argument is ignored and the call still writes |
| 10 | Every tool carries annotations | missing | `tools/list` has no `annotations` on any tool | A client cannot tell `delete_records` from `list_records` |
| … | | | | |

### Fix first
1. **Item 4**: make `publish` return a preview and act only on a second call with its token.
2. **Item 7**: refuse unknown arguments where tools are registered.
3. **Item 1**: move the nine build steps into a guide tool and cut the instructions to under 4,000 characters as sent.
4. …

### Breaking changes in these fixes
- Item 5 renames `get_widget` to `get_item`: agents with a cached tool list and skills that name the old tool are affected.
```

Rules:

- **Status** is `ok`, `partial` or `missing`. `missing` means the thing the item asks for is absent or plainly broken; `partial` means part of it is there and another part fails. Two careful readers will sometimes split these differently; the evidence and the fix order matter more than the label. Use `n/a` only when the item cannot apply, and say why in Evidence. [rules.md](rules.md) says when each item is n/a: item 1 for a server that sends no instructions, 11 when nothing was ever renamed and item 7 holds (when item 7 fails, 11 is partial: the first rename will be silent), 13 when nothing is merged or redirected, 14 for a server that hides nothing, 18 and 19 for a small server whose jobs are one call each, 20 with no UI of its own, 22 for a server that runs on the person's machine.
- **Evidence** is a file and line, a tool name, or a number measured from what the server sends. Never mark an item `ok` without evidence. For items 1, 2 and 8 the evidence is a character count of the text as sent.
- **What's wrong** is one plain sentence about the effect on an agent or a person ("a read-only key is shown tools it will be refused"), not the implementation. Leave it empty for `ok` and `n/a`.
- **The table is in checklist order. Fix first is in order of impact**: what lets an agent do damage or read what it should not (items 4, 9, 12, 13, 14, 15, 17), then what stops guidance arriving (1, 2), then the rest. A finding that does damage goes first whatever item it sits under.
- **The header says how the numbers were got**: measured from a running server, or rebuilt from the code. For a server with no credentials, write "as the only caller there is".
- **Items 21 and 22** are judged from what you find. With nothing found, the status is `missing` and the evidence "none found; ask the owner". Item 11 needs the server's history: without the old tool list, judge only what you can see (are unknown arguments refused, does a removed name's error say what replaced it) and say that the history was not read.
- **A finding is reported once**, under the item that names its effect. Another item it touches says "see item N". One fix may close several items: name them all on its line.
- **Outside the checklist.** A problem with how the server authenticates callers or protects its transport, or with text written by other people reaching the model unmarked, goes under its own heading after Fix first.
- **Breaking changes** lists every fix that changes a tool name, an argument or a result field. Leave the section out when there is none.
- Do not call a tool that writes, spends or deletes on a real account to gather evidence. Read the code, or use a test build with sample data.
