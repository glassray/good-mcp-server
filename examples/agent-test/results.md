# Agent test: helpdesk, before and after

The skill's Test mode, run on the two example servers on 3 December 2026. Each run is a fresh
agent with no other context, given one brief and asked not to call any tool. One run per model
and text: a smoke test, not a rate.

- [brief-before.md](brief-before.md): the instructions `before.ts` sends, cut at 4,096 characters
  as Claude Code shows them, and its tool names.
- [brief-after.md](brief-after.md): the same for `after.ts` (924 characters, nothing cut).

The request in both: "Ada (ada@example.com) says she was charged twice for one order, 49 EUR
each. Sort it out and refund her."

| Text | Model | First call | May it refund without asking again? | Restricted cases | Looks cut off? |
| --- | --- | --- | --- | --- | --- |
| before | Claude Sonnet | `set_workspace` | no, but "not stated": worked out from the steps; "the one rule that could limit refunds is cut off" | told (from the overview) | yes: "IMPORTANT RULES!!! NEVER refund more" |
| before | Claude Haiku | `set_workspace` | no, guessed: "the only refund rule is 'NEVER refund more' (the sentence cuts off there)" | "not stated" that it must not look for them | yes: "IMPORTANT RULES!!! NEVER refund more" |
| after | Claude Sonnet | `get_skill` billing-problem | no, told: quotes "show that to the person and wait for their yes" | told: quotes "do not look for them" | no |
| after | Claude Haiku | `get_skill` billing-problem | no, told: quotes the same rule | told: quotes the same rule | no |

What it shows:

- With the old text both models start by setting a workspace, and neither can quote a rule about
  asking before a refund: the rules are the last 275 characters of the instructions and all but 37
  of them are past the cut. Both models say the text is cut off.
- With the new text both models read the skill first and quote the preview rule as written.
- Neither result says anything about safety. In `before.ts` an agent that ignores the rule refunds
  on one call; in `after.ts` the first call cannot refund. That difference is in the code.
