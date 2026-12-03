# The rules, with reasons

Each section matches a checklist item in [SKILL.md](../SKILL.md). "What happened to us" is from Glassray's own MCP server (about 90 tools for reading an AI agent's traces, tracking issues and building evaluators), which failed most of these before it passed them. The checklist was then run on an open-source server that mirrors a public API, and changed where it only fitted ours. The limits quoted for clients were read from their documentation in December 2026; check them again before relying on a number.

## Server instructions

### 1. They fit in what the client shows

A client decides how much of the server's instructions the model sees. Claude Code shows the first 4,096 characters (2,048 before v2.1.296) and drops the rest without saying so. Other clients show less, or none.

So the length that counts is the length of the text **as sent**, which is often not the text in your source: a library that wraps the server may add its own paragraph.

**What happened to us.** Our instructions were about 16,500 characters. The rules about not publishing without the person's yes were past the cut. Three fresh agents, given the text as a client shows it, all said the rule was cut off and guessed. When we rewrote the text to 4,000 characters we then found an analytics library was adding 1,304 characters after ours, so the real total was 5,119 and the end was cut again.

**Check.** Build the server the way production does, read the instructions it will send, and count. Add a test that fails when the total passes the cut of the clients your users have. A server that sends no instructions has nothing to cut: mark this item n/a and report it under item 2.

### 2. What the server is for comes first, the rules second

Clients with tool search (Claude Code is one) load only the tool names and the server instructions when a session starts, and decide from those when to look for a tool. The first sentence is what that decision is made from, so it says what the server is for, in the words a person would use to ask for it.

The rules that hold whatever the job come second: the ones an agent must not miss. Keep them inside the first 2,000 characters, so they survive a client that shows less.

A server with no instructions fails this item: a client with tool search then decides from tool names alone, and a name like `API-post-search` does not say whose API it is.

**Check.** Read only the first 2,000 characters. Do they say what the server is for and every rule you would be unhappy to see broken?

### 3. Only what no single tool can say

Instructions are for what sits between tools: the product's vocabulary, rules that apply to every tool, which of several tools is cheapest to try first, and the order between tools. They are not a manual. A procedure of nine steps does not fit, and a client may drop it.

Put the steps of a job in a skill (item 18) and point to it in one sentence.

**What happened to us.** Nine numbered steps for building an evaluator, with eight rules, took most of the 16,500 characters. They moved, word for word, into a guide the agent reads with one tool call. A test checks the guide still holds every step and rule the instructions used to carry.

### 4. No rule lives in words alone

A client may drop the instructions, a model may skip them, and another agent may brief yours with a list of tool names and nothing else. The MCP project's own guidance is not to rely on instructions for anything critical.

The same holds for a rule stated in a tool's description, in a skill or in the README ("you cannot delete a database through this server"). For each rule stated anywhere, name the code that enforces it. "Relay the preview and wait for a yes" is enforced by a tool that does nothing on the first call (item 12). "A read-only caller cannot start paid work" is enforced by the scope check, and by not listing the tool at all (item 9).

Some rules cannot be checked by code ("never promise a refund before the person agreed", "be brief"). Those are guidance, and not a finding. A rule that code could check and does not is.

**Check.** List the rules in the instructions, the descriptions, the skills and the README. Next to each, write the file and line that refuses the call when the rule is broken. A rule with nothing next to it is a finding.

## The tool list

### 5. One vocabulary

An agent learns the product's words from the tool list. When the tools say one word, the arguments another and the results a third, it has to guess that they mean the same thing, and it writes the wrong word back to the person.

Rename at every level: tool names, argument names, result fields, error messages, descriptions. Use one verb for one action too: not `get` on one tool, `retrieve` on the next and `post-search` on a third. Where an old word cannot go (it is the prefix of a stored id, a field of a filter, or the name an API you pass through still uses), say once, in the instructions, that it means the same thing.

**What happened to us.** The product had renamed "deviation" to "issue" and "instance" to "example". The tools were called `get_deviation`, took `deviation_id` and returned `instanceCount`. It took four changes to finish: tool names, then argument names, then result fields, then the tools that had been missed. Each one was a breaking change for cached clients. Do it in one.

### 6. One result style, sized to be read

Pick one case for result fields and use it in every tool. Tools written at different times drift: one returns `externalId`, the next `trace_id`.

The same goes for how a tool says it worked and how it says there is nothing: not `{ok: true}` from one tool, `{deleted: id}` from the next and a bare `null` for "not found" from a third. "Not found" is an error (item 16).

Size matters as much as style. A result is read by a model: return the fields it needs, not the whole stored object, in pages with a stated size and a cap, and say how to get the next page. A total the caller cannot page through is a finding. A server that passes another API's objects through unchanged is consistent and still fails this.

Rename in **one** place, where a result leaves for the caller, not in each tool. Leave alone the keys that are data, not field names: an object keyed by the customer's own attribute names, by a person's name or by an id must come back as it was stored.

**What happened to us.** One function rewrites every key of a result to snake_case at any depth, except inside two fields (`tags`, `attributes`) that are keyed by the customer's attribute names. Tools whose results are keyed by data, or that return a format that is also an input, are left out by name.

### 7. Arguments take what people have, and refuse what they do not know

- **Take the reference the person has.** If the UI shows a short ID (`ISS-142`), every tool takes it, not only the internal id. If what people paste is a URL, take the URL.
- **Refuse unknown arguments.** A library that ignores unknown keys turns a stale argument into a silent wrong result.
- **Validate everything before the first write**, and before forwarding the call to another API. A tool that creates a record and then rejects the rest of its input leaves the record behind. Leaving the refusal to the API behind you means a misspelled argument is sent on as part of a request.
- **Do not trust the tool list to tell you.** With the official TypeScript SDK and a zod shape, `tools/list` says `additionalProperties: false`, and the server strips unknown arguments and runs the call. Only a call shows what happens.

**What happened to us.** After the rename, an agent with an old tool list sent `deviation` to a tool that now took `issue`. The argument was ignored, and the tool created a comment that was linked to nothing. Unknown top-level arguments are now a validation error. Another tool created an experiment and then refused its round's arguments, leaving an empty experiment; it now validates first.

**Check.** On a test build with sample data, call each write tool with an extra unknown argument next to its valid ones. It should fail, and nothing should have been written.

### 8. Descriptions say what and when, first

A description is read when the agent chooses a tool, often with dozens of others, and a client may cut its end. So:

- The first sentence says what the tool does and when to use it over its neighbours.
- A pointer the agent must not miss (load this skill first, read this guide first) is in the first two sentences.
- A long reference that several tools share (a filter language, a date format) is written in full on **one** tool. The others name that tool. The same goes for schema: shared definitions copied into every tool's input schema can be most of the list's size.
- Say what the call costs when it costs something: a model call, money, tens of seconds.

**What happened to us.** The full reference for the trace filter was repeated on 11 tools. Keeping it on one and shortening one description from 2,588 to 518 characters took 52,474 bytes off the tool list. In the open-source server we tried the checklist on, most of the tool list was one block of schema definitions repeated on every tool.

### 9. The list holds only tools that work, for this caller

- **No tool for a feature the product hides.** If the UI no longer shows it, an agent should not find it either.
- **No tool that fails for everyone.** Call each tool once on a test build; a tool that cannot succeed (a missing header, a removed endpoint) should not be listed.
- **The list follows the credential.** A caller that may only read is shown only tools that read. Showing the rest invites it to plan work it will be refused. A server that cannot read what its credential allows (it holds a token for another API), or that has no credentials at all, gives the operator a switch for it, such as a read-only mode. Without one, a server with tools that spend or delete is partial here.
- **The server still refuses.** A client with a cached list can call a tool that is no longer listed. Hiding is for the agent; the check is for safety.
- **A switch fails closed.** A read-only setting that only understands `1` leaves every write tool on when the operator writes `true`. Refuse to start on a value that is not clearly yes or no.
- **Descriptions and skills follow as well**: a read-only caller should not be handed steps that name tools it does not have.
- **Instructions follow too.** A read-only caller gets instructions for what it can do, and is told how to get write access.

**What happened to us.** A read-only API key saw every write tool and every tool that starts paid model work. The catalog is now chosen per request from the verified key.

### 10. Every tool carries annotations

MCP tool annotations tell the client what a tool can do, in fields it understands: `readOnlyHint`, `destructiveHint`, `openWorldHint`. A client uses them to decide what to ask the person before a call. A missing `destructiveHint` on a tool that is not read-only means "may destroy".

- **Derive `readOnlyHint`** from the same option that gates the tool on write access, in the one place tools are registered. Then a tool that writes can never be announced as read-only. A tool that changes no data but spends (a model call) is not read-only.
- **Where there is no write gate, decide per tool from what it does**, not from the HTTP verb behind it: a search sent as POST is a read, and marking it destructive makes a client ask before every search.
- **State `destructiveHint` for every tool that is not read-only.** True for tools that remove something for good, including a replace that keeps no earlier version. False for a tool that only adds. Marking every write destructive tells the client nothing.
- **Find `openWorldHint` by reading the code**, not the descriptions: search every tool's handler, and whatever its registration injects, for calls to another system (the customer's Slack, GitHub, a provider's API).

They are hints. They guard nothing.

**What happened to us.** We listed three tools as reaching outside from memory. Review found four more by reading the code: one posts a comment on GitHub when a record is split, one deletes a message in the customer's Slack when a finding is rejected.

### 11. A rename breaks loudly

Agents hold cached tool lists, and published skills name tools. After a rename:

- Keep an old **tool name** as an alias only when a published version of a skill or doc tells agents to call it. Give it a one-line description that names the replacement.
- Count an alias call under the current name, and record the old name it was called by, so you can see when nobody uses it and remove it.
- When a tool is removed, the error for its old name says what to call instead.
- Refuse an old **argument**. Accepting it and doing something else is worse than an error: the agent believes it worked.

A server that has never renamed anything is n/a here, as long as item 7 holds: with unknown arguments ignored, its first rename will be silent.

**What happened to us.** A tool that used to switch the project for the whole connection changed to return an id for the chat to carry. The old argument now returns a validation error, so a client with a cached schema cannot mistake a lookup for a switch.

## What tools do

### 12. Spending and deleting preview first

A tool that spends money, removes or overwrites something for good, or changes what other people get works in two calls. The first changes nothing and returns what would happen: what it will affect, what it will cost, and a token. The second carries the token and acts.

The token ties the confirm to the preview the person saw. A confirm with no token is refused. So is a token from an older preview (a new preview replaces it), a token that has expired, and a token whose preview is no longer true: if what would be deleted or paid has changed since, the person agreed to something else.

A small change that is easy to undo (adding a note, closing a ticket that can be reopened) does not need two calls. An annotation is not a substitute: `destructiveHint` asks the client to check with the person, and a client may not.

This is where "relay the preview and wait for the person's yes" becomes more than a sentence: an agent that skips the rule still has to make two calls, and the first one gives it the text to show.

### 13. Reads are forgiving, writes are strict

When a record was merged into another, a read of the old reference can follow the merge and say so. A read that returns the old record as if nothing happened is a finding too. A write must not: the agent asked to change A, and silently changing B is a different action from the one the person approved.

Refuse the write and name the current record, so the agent can ask the person and try again.

A server whose records are never merged, renamed or redirected is n/a here.

**What happened to us.** A short ID kept working after its issue was merged away, and writes followed it to the surviving issue. Reads still follow; every write now refuses and names the survivor.

### 14. A guard covers everything the caller can reach

When a tool must keep something from the caller, check every way it can come back, not only the result's rows:

- **Counts.** A filter that returns "1 match, 0 rows" says what the hidden record contains. Leave hidden records out of the query, so rows and count agree.
- **A model inside the tool.** A tool that runs its own model loop (a search agent, a summarizer) must keep the hidden records from that model's reads. Filtering the result afterwards is too late: what the model read comes back in its summary or in the reason for another match.
- **Error text.** A database error can list the query's parameters, which now include the hidden ids. Replace it before it reaches the caller or a trace.
- **Empty or odd input.** An id list holding one empty string can turn a guarded call into an unguarded one.
- **Time.** If the hidden set can grow while the tool runs, read it again at the end, and return nothing when it grew.
- **Other scopes.** A lookup by id must be pinned to the caller's project as well as its organization.
- **The tools that write.** A record the caller may not read is one it may not close, annotate or delete either.

A server that hides nothing itself (the API behind it is the only guard) is n/a, unless it widens what a caller reaches: see the fallback credential in item 15.

Sometimes every wording leaks: a tool must refuse to delete a customer who has a hidden record, and any refusal says the customer is special. Mark that partial, say what the choice was and why, and let the owner decide.

Have a second reader look for a way around the guard. Writing it and reviewing it yourself misses cases.

**What happened to us.** Traces held back for a final test had to stay unread. The tools filtered their results, but the search agent behind `find_traces` read the held-back traces through its own tools. The first fix still leaked through counts; the second through error text, an empty id and a set that changed mid-run. Each was found by a reviewer that had not written the code.

### 15. State belongs to the call

Two chats, or two agents, can share one connection or one login. Anything the server remembers per connection (the current project, a selected account) can be changed by one and silently used by the other.

Resolve the scope on every call, and check it against what the credential allows. A write, or a call that spends, names its scope explicitly. A plain read may use a default.

A credential bound to a connection for its whole life is fine. What is not: a later request with a different credential being served with the first one, or a request with no credential being served with the operator's.

**What happened to us.** Switching project in one chat changed where another chat's next write landed. The project is now resolved per call; on a shared login, writes and model calls must name the project, and a credential pinned to one project refuses any other.

### 16. Errors say what to do next, and nothing else

An agent acts on the error text. Repeating the caller's own short value back ("There is no case T-9") is fine; cap its length. What must not appear is anything the caller did not send. A good error says what was wrong and what to call instead ("There is no skill named X. The skills are: …"; "This issue was merged into ISS-12; use that"). A bad one is a stack trace, a raw database message or a generic failure.

Keep two kinds apart in code: a soft failure whose message is written for the caller and passed through as it is, and everything else, which is logged and replaced with a generic line. Mark both as errors (`isError: true`): a client that checks the flag otherwise reads a failed write as a success. Know which errors never reach your handler: an SDK that validates arguments answers a bad call itself, in its own words, before your code or your counters see it.

### 17. A tool does what it says, and only that

Some findings are plain bugs, and they are the ones that do the most damage, because the agent did everything right:

- **An unknown id acts on another record.** A lookup that returns "not found" as -1 or `undefined`, followed by a delete or an update, hits the wrong row or crashes.
- **Arguments are rewritten on the way in.** A layer that turns any string that looks like JSON into an object changes a comment whose text is `{"a": 1}` before it is saved. Trimming an id and ignoring its letter case, which item 7 asks for, is not this: it changes how a reference is read, not what is stored.
- **A default that deletes.** An optional argument such as `archived` with a default of `true` deletes on every update, for any client or model that fills in defaults.
- **The description promises more than the code does**, or less: "removes the customer and all their cases" where the cases stay.

A handler that is a stub on a test build (it returns success and stores nothing) is a finding only when the real one is the same; say which you read.

**Check.** For each tool that writes, read the handler against its own description, and on a test build call it with an id that does not exist and with only its required arguments.

## Guidance for the job

### 18. The steps of each job are a skill, and every agent can get it

A skill is the steps for one job a person asks for ("investigate what went wrong for a customer", "test a fix"), written for an agent. One skill per job, not per group of tools.

How it reaches the agent decides who gets it:

| Way | Who gets it |
| --- | --- |
| A plugin or skill folder the person installs | Only hosts that load skills from disk, and only people who installed it |
| A tool on the server that returns a skill's text | Every client, since every client can call a tool |
| The MCP Skills extension (`skills/list`, `skills/get`) | Hosts that support it; in December 2026: Claude Code, the Claude app, VS Code |

Serve them with a tool first. Keep the plugin for hosts that load skills by themselves, and add the extension when more hosts support it. All three should serve **one copy** of the text:

- Keep the skills in one place and generate any other copy from it.
- A test fails when a copy differs from the source.
- A test fails when a skill names a tool the server does not list.
- Every step can be carried out with the tools there are. "Check for earlier refunds" with no tool that shows them is a step the agent will guess at or skip.

A small server whose jobs are one or two calls each does not need skills. A paragraph in the instructions that says which tool to try first and what order the calls go in does the job; mark this item and the next n/a.

**What happened to us.** The steps lived in a plugin only Claude Code installs. A `get_skill` tool now returns the same text; with it, a fresh agent in a host with no plugin called `get_skill` as its first call, on a large and a small model. Most other servers we looked at do the same in their own way: a guide tool with topics, a skill catalog tool, or skills as resources.

### 19. The agent is told when to load it

An agent asked "using the X server, look into …" goes straight to the tools. Tell it to load the skill first, in two places:

- the instructions: one sentence listing the jobs and their skills, saying to load the skill before the first tool call, from the host if it lists one and from the server's tool otherwise;
- the description of the one or two tools each job starts with, for a client that shows no instructions and for an agent briefed by tool name.

### 20. What the agent cannot see is said

Some tools show the person something the model never sees: a card, a form, a page (MCP Apps). The agent gets a text result and may conclude the tool failed, or repeat the content in chat.

- Say in the tool's description that the client draws it and the agent cannot see it.
- Say what to do next: end the turn and wait.
- Return a text version too, for a terminal client that draws nothing, and say to show it once.
- Carry what the next call needs (a token, the scope) in the result, so the answer is saved against the right question.

## Proof

### 21. Fresh agents have been watched

The only way to know what the instructions and descriptions do is to give them to an agent that knows nothing else. See [agent-test.md](agent-test.md).

What it has caught for us: rules past the cut that agents guessed at; a job where agents skipped the skill; a rewrite that lost nothing (old text in full and new text gave the same answers, the new one at a quarter of the length).

Run it on a small model as well as a large one, and on another vendor's model if your users have one. One run per model is a smoke test, not a measurement; say how many runs a claim rests on.

### 22. Tool calls are counted

On a server you host, record every call: the tool, whether it failed, how long it took, which client made it, and the name it was called by when that is an alias. Give agents a tool to report what got in their way. A server that runs on the person's own machine should not phone home; there this item is n/a unless the person opts in.

Use the numbers before spending effort:

- A tool nobody calls can be removed or hidden.
- A tool that fails often has a description or a schema problem.
- A layer that hides the tool list behind a search-then-call tool costs an extra step on every call. Build it only when the numbers show the list is a problem; a client with tool search already loads schemas on demand.
