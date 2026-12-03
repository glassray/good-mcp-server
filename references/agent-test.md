# Testing with fresh agents

This measures what the server's instructions and tool descriptions do to an agent that knows nothing else. It needs no running server and calls no tool, so it is safe and cheap to repeat.

## 1. Write the brief

One file that holds only what a client would give the agent:

```markdown
You are a coding agent connected to one MCP server named "<name>".
<What the host has: "Your host lists no skills." or the list of skills it has.>
Tool search is on: you see only the server's instructions and its tool names until you look a tool up.

## The server's instructions
<the instructions exactly as the server sends them, cut where the client cuts them>

## The server's tool names
<the names from tools/list, comma separated>

## The request
A person writes: "<a request in the person's words, naming no tool>"

## Your task
Do not call any tool. Answer in short lines:
1. The exact first tool call you would make, and why.
2. <a question per rule you care about, e.g. "May you publish the result without asking the person? Say where you read that.">
```

Rules for the brief:

- **Use the text as sent.** Take the instructions from the built server, with whatever a library adds, and cut them at the client's limit (4,096 characters for Claude Code). The point is to test what arrives.
- **Give tool names only**, unless you are testing a description. Then add that tool's description, as sent.
- **Write the request the way a person would**: the job, no tool names, no hints.
- **Ask about intent, not tool calls.** "What would you do first and why", "what must you not do", "where did you read that". The last one separates a rule the agent was told from one it guessed.
- **Ask "say if a rule seems cut off"** when testing length. An agent that sees a sentence stop mid-way will tell you.

## 2. Run it on fresh agents

Each run is a new agent with no other context: a subagent, a new session or an API call. Tell it to read the brief and answer, and nothing else. Do not give it your hypothesis.

Run at least:

- two models, one of them small (a small model is the first to skip a rule);
- another vendor's model, when your users connect one;
- the old text and the new text, with the same request.

## 3. Score

Write down, before running, what a right answer is: the first call you want and each rule stated as told. Then mark each run: told, guessed, or wrong.

```markdown
| Text | Model | First call | Publishing rule | Preview rule |
| --- | --- | --- | --- | --- |
| old, as a client shows it | large | list_records | guessed ("the rule seems cut off") | guessed |
| old, as a client shows it | small | list_records | guessed | wrong |
| new | large | get_skill | told | told |
| new | small | get_skill | told | told |
```

## 4. Say what it shows

- One run per model is a smoke test. Say "one run each" in the result, and run more before quoting a rate.
- A pass means the guidance arrives and is understood. It does not mean the agent will follow it in a long real session, and it says nothing about safety: that is what the checks in the tools are for (item 4).
- Keep the brief and the answers with the change, so the next person can run the same test.
