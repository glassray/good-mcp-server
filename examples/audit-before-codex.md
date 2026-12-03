## MCP server audit: helpdesk

Read: SKILL.md and references/rules.md, references/audit.md, references/agent-test.md; in examples/, only before.ts, dump.ts and package.json. Instructions as sent: **4,334 characters** (4,334 UTF-8 bytes). tools/list: **8 tools, 2,307 UTF-8 bytes** for the compact full result; its tools array is 2,297 characters/bytes, the number dump.ts prints. Measured from a running server, **as the only caller there is**, with Node 24.16.0 and the installed TypeScript SDK over linked in-memory transports. Ran the full dump and sample-data calls to all eight tools, each with a valid input plus an unknown argument and with empty/nonexistent references where applicable; also tested restricted and merged tickets, workspace changes, invalid workspace values, deletion effects, refund acknowledgments and SDK validation failures. No real account, payment or external API was used.

Scope: before.ts is the audited implementation. Its add_note and refund_order handlers only return acknowledgments (before.ts:106, before.ts:113); these tests establish their returned responses, not persisted notes or real refunds. Production parity, rename history and excluded tests were not inspected. No operator/environment switches are implemented in the permitted server source. A second reader independently checked restricted-data and workspace guard coverage.

The comparison below uses Claude Code's documented **default** 4,096-character instruction limit, verified on 2026-12-03; a configured limit can differ. The wire text was measured, and its prefix was sliced for analysis; a running Claude Code UI was not tested. [Claude Code MCP documentation](https://code.claude.com/docs/en/mcp#tool-search-for-mcp-server-authors).

| # | Item | Status | Evidence | What's wrong |
| --- | --- | --- | --- | --- |
| 1 | Instructions fit in what the client shows | missing | Measured 4,334 characters, 238 beyond the default limit; before.ts:33, before.ts:65. The first 4,096 end with “NEVER refund more ”; the exact-amount rule starts at character 4,143. | A client using that default loses the completed refund-limit rule and the final exact-amount, deletion-confirmation and restricted-case rules. |
| 2 | What the server is for comes first, the rules second | partial | Measured first sentence: “Welcome to the Helpdesk MCP server!”; purpose starts at character 37, billing steps at 475 and the final safety block at 4,060; before.ts:33, before.ts:37, before.ts:59, before.ts:65. | The purpose occupies the second sentence and workflows push essential cross-tool rules beyond the first 2,000 characters. |
| 3 | Only what no single tool can say | partial | Instructions include vocabulary and workspace rules, but also eight billing steps, four login steps and four deletion steps; before.ts:35, before.ts:37, before.ts:47, before.ts:53, before.ts:59. | Job procedures fill the instructions instead of being loaded as job-specific skills. |
| 4 | No rule lives in words alone | partial | before.ts:43 requires a note before a change and before.ts:45 says to close after the refund; before.ts:120 and before.ts:122 check neither. In a fresh fixture, closeTicket({caseId:"T-1"}) changed open to closed without an earlier note or refund. See items 12, 14 and 15 for the other safety effects. | A caller can close a ticket without the workflow prerequisites stated in the instructions. |
| 5 | One vocabulary | partial | before.ts:35 calls records cases; searchTickets/getCase/closeTicket mix ticket and case names; before.ts:85 uses caseId, before.ts:101 uses ticket, before.ts:106 returns note_added_to, and before.ts:95 uses customer_id. No terminology mapping is given. | An agent must translate between case and ticket and between incompatible naming styles when moving between tools. |
| 6 | One result style, sized to be read | partial | Common JSON text wrapper at before.ts:69, but caseId/customerId at before.ts:89, note_added_to at before.ts:106, refunded at before.ts:113, closed at before.ts:123 and deleted at before.ts:133. Search returns every visible match without a page-size argument, cursor or cap at before.ts:73 and before.ts:79. Hidden-count handling is covered by item 14. Not-found handling: see item 16. | Results vary in field and success conventions, and search has no bounded page or next-page contract. |
| 7 | Arguments take what people have, refuse what they do not know | partial | Short T-1 works, but all eight tools accepted unexpected_argument beside otherwise valid arguments, although all eight advertised additionalProperties:false. A close call with that extra key changed status and a delete call removed c_1. Schemas at before.ts:73, before.ts:85, before.ts:95, before.ts:101, before.ts:112, before.ts:118, before.ts:129, before.ts:139 are plain shapes. set_workspace accepted "", "unknown" and "true"; refund_order acknowledged order_id:"" with amount_cents:-0.5. Required fields and Boolean-versus-string validation did fail before the handler. | Stale arguments are silently discarded and invalid values can be accepted instead of prompting the caller to correct them. |
| 8 | Descriptions say what and when, first | partial | Measured description lengths: searchTickets 7; getCase 18; get_customer 13; add_note 23; refund_order 16; closeTicket 16; delete_customer 18; set_workspace 18 characters. before.ts:73 says only “Search.”; the other registrations name an action without a use condition. | Tool selection has almost no guidance about what to search, when to choose a tool or which prerequisite applies. |
| 9 | The list holds only tools that work, for this caller | partial | All eight listed tools returned normal sample responses with valid arguments. The complete registration path, before.ts:67 through before.ts:144, has no read-only operator mode, conditional catalog or write-access check; before.ts:132 performs deletion for the sole caller. No credential variants exist in this file. | An operator cannot expose a read-only helpdesk session or block writes from a cached tool list. |
| 10 | Every tool carries annotations | missing | Measured tools/list: annotations absent on 8/8 tools, including searchTickets, closeTicket and delete_customer; registrations start at before.ts:71 and end at before.ts:144. | Clients receive no structured read-only, destructive or open-world hints for these tools. |
| 11 | A rename breaks loudly | partial | Rename history and an old published catalog were not read; no historical rename is asserted. The measured acceptance of unknown arguments in item 7 prevents the skill's n/a condition from holding. An arbitrary unlisted name produced only the SDK's generic tool-not-found error, which establishes nothing about a historical replacement. | A first argument rename can silently discard a cached argument; see item 7. |
| 12 | Spending and deleting preview first | missing | delete_customer({customer_id:"c_1"}) removed c_1 on its first call, without a token; before.ts:129, before.ts:132. The confirmation rule is at before.ts:61 and before.ts:65. refund_order has no preview/token fields and immediately returns refunded:true even for repeated 10,001-cent calls at before.ts:112 and before.ts:113; that is a sample acknowledgment, not proof that money moved. | Customer deletion proceeds without a preview tied to the person's confirmation. |
| 13 | Reads are forgiving, writes are strict | missing | Seed T-2 is merged into T-1 at before.ts:20. getCase("T-2") returned the old body/status without a redirect notice or mergedInto at before.ts:89. add_note("T-2") reported note_added_to:"T-1" at before.ts:105; closeTicket("T-2") actually closed T-1 at before.ts:121 and before.ts:122. | Reading the old ID conceals the merge, and writing through it changes a different ticket. |
| 14 | A guard covers everything the caller can reach | partial | Search filters restricted rows at before.ts:79 but searchTickets({query:"Lawsuit"}) returned total:1, rows:[]. getCase("T-3") exposed the entire restricted ticket in an isError:true result, including its legal body, at before.ts:88. closeTicket("T-3") returned closed:"T-3" and mutates status at before.ts:122; add_note("T-3") only acknowledged acceptance at before.ts:106. After set_workspace("us"), getCase("T-1") returned the EU ticket and closeTicket("T-1") closed it: lookups at before.ts:87 and before.ts:120 lack workspace checks. get_customer also returned c_1 across that selection at before.ts:96. | Hidden content leaks through counts and errors, and direct lookups and writes bypass the intended visibility boundaries. |
| 15 | State belongs to the call | missing | currentWorkspace is process-global at before.ts:31, reassigned at before.ts:141 and read by search at before.ts:76. The same search for "Password" returned zero rows after selecting eu, then T-4 after another selection of us. Mutating calls have no explicit workspace argument. | One chat's workspace selection changes another chat's later search scope, and writes do not explicitly name their workspace. |
| 16 | Errors say what to do next, and nothing else | partial | SDK validation failures and thrown handler failures measured isError:true. Missing/empty getCase IDs exposed “Cannot read properties of undefined (reading 'restricted')” from before.ts:87; closeTicket exposed “Cannot set properties of undefined (setting 'status')” from before.ts:122. get_customer with a missing/empty ID returned text "null" with no isError at before.ts:96. The restricted-data error is reported only under item 14. | Some failed lookups look successful, while others expose implementation errors without a useful next step. |
| 17 | A tool does what it says, and only that | missing | before.ts:131 returns index -1 for an unknown customer and before.ts:132 calls splice(-1,1). In separate fresh fixtures, deleting c_999 or "" returned success and changed get_customer("c_3") from Alan Turing's record to null. before.ts:61 promises deletion of the customer's cases, but after deleting c_1, getCase("T-1") and getCase("T-2") still returned both tickets; before.ts:132 removes only the customer. | A nonexistent customer reference deletes someone else, and a valid deletion leaves case data the instructions say was removed. |
| 18 | The steps of each job are a skill, and every agent can get it | missing | Three multi-step jobs are embedded at before.ts:37, before.ts:47 and before.ts:53; the measured eight-tool catalog has no skill/guide retrieval tool. Billing step 4 at before.ts:41 asks for customer-name search, but before.ts:76 searches only subject/body; searchTickets("Ada Lovelace") returned zero despite c_1's two tickets. | Clients cannot retrieve job skills, and one stated workflow step cannot find the seeded customer's tickets as instructed. |
| 19 | The agent is told when to load it | missing | No skill-loading instruction appears in the measured 4,334 characters or in any measured description; before.ts:33, before.ts:73, before.ts:85. Skill delivery itself is covered by item 18. | An agent starting a multi-step job is never told to load its workflow first. |
| 20 | What the agent cannot see is said | n/a | No client-drawn UI is returned: before.ts:69 emits only text content, and every handler uses it. | |
| 21 | Fresh agents have been watched | missing | none found; ask the owner. No saved fresh-agent test is referenced in the three permitted example files; the excluded agent-test directory was not inspected. This audit's probes and source-aware second reader are not fresh-agent guidance tests. | There is no reviewed evidence that the guidance reaches and is understood by fresh agents, including a small model. |
| 22 | Tool calls are counted | n/a | The audited entry point runs on the person's machine using StdioServerTransport at before.ts:148 and before.ts:149, with local in-memory data at before.ts:18 and before.ts:24; the skill exempts local servers without telemetry opt-in. | |

### Fix first

1. **Item 17 — stop wrong-customer deletion.** Refuse an empty or nonexistent ID before any mutation; require a resolved customer, and never pass a negative lookup index to splice. The measured c_999 and empty-string cases must leave every customer unchanged.
2. **Item 14 — close visibility bypasses.** Resolve workspace and restriction checks before reads or mutations, filter restricted records before counting, and replace the restricted-ticket exception with a safe refusal. Check indirect customer access consistently. Verify rows, counts, error text and close operations with restricted and cross-workspace fixtures; have an independent reader review the guard.
3. **Items 12 and 4 — require a deletion preview and confirmation token.** The first call must change nothing and state the exact customer and records affected. Bind the second call to that scope and payload, expire tokens, supersede earlier previews and reject changed targets. Apply the same protocol to any real refund implementation; the sample refund acknowledgment alone does not establish payment behavior.
4. **Items 15 and 14 — resolve scope for each call.** Remove the shared mutable workspace selector from execution. Have mutating calls name the workspace, validate it against the supported values and caller's allowed scope, and ensure reads and writes resolve the same boundary.
5. **Item 13 — handle merges explicitly.** Return the current ticket and a redirect notice on reads; refuse writes to T-2 and name T-1 rather than changing it implicitly.
6. **Item 17 — reconcile deletion behavior and its promise.** Decide the intended deletion contract before release. If customers and cases must both be removed, preview and remove that exact set atomically; if cases are retained, change the instructions so agents do not report their erasure.
7. **Items 7 and 11 — reject unknown keys before execution.** Enforce strict argument objects at the callable boundary, including through the SDK, and validate nonempty identifiers, allowed workspaces and valid amounts before side effects. Preserve required-field/type rejection. Check the actual old catalog before designing replacement errors or aliases; count any necessary aliases.
8. **Item 4 — enforce workflow conditions on state changes.** If closing after an audit note and refund is a requirement, check recorded prerequisites before changing status. Otherwise change the stated workflow requirement to match the intended contract.
9. **Item 9 — provide a read-only operator mode.** Validate its setting, hide mutating tools in that mode and refuse those calls even when a client retained a write tool's schema. Instructions and any future skills must follow the selected capabilities.
10. **Items 1, 2, 3, 18 and 19 — move workflows to served skills and front-load rules.** Start with the server's purpose, then cross-tool rules within 2,000 characters; keep the complete runtime instruction string within supported client limits. Serve one source of each job's skill through a tool, name when to load it in instructions and entry-tool descriptions, and validate skill/tool references. Replace customer-name search with a supported customer filter or a documented usable lookup path.
11. **Items 5, 6 and 16 — make the public contract consistent.** Choose the product's ticket/case vocabulary and one field/success convention, expose a bounded search page with a next-page mechanism, return marked actionable not-found errors, and sanitize unexpected handler failures. Preserve customer-owned data keys.
12. **Items 8 and 10 — make the catalog informative.** State each tool's action and selection condition in its opening sentence, and add annotations based on actual handler effects. State destructive and open-world hints for each mutating tool; derive read-only hints from the same capability decision used to guard calls.
13. **Item 21 — obtain and run saved fresh-agent tests.** Ask the owner for existing evidence before assuming none exists. Test the current and revised runtime guidance with the same scored briefs on at least two models, including a small one, and retain the briefs and answers. No fresh-agent outcome is claimed by this audit.

### Breaking changes in these fixes

- **Items 7 and 11:** rejecting previously ignored arguments and invalid values changes which existing calls succeed; update published callers and skills together.
- **Items 12, 15 and 14:** preview/token and explicit-workspace arguments change mutating tool schemas and their call sequence; cached clients and workflows must be updated.
- **Item 13:** adding redirect metadata changes read results, and refusing old merged IDs changes accepted write targets.
- **Items 5, 6 and 16:** vocabulary, field names, success/error envelopes and pagination change public input/output contracts; choose exact replacements deliberately and preserve only aliases required by actual published references.
- **Items 17 and 9:** changing deletion to include cases changes its destructive scope, and read-only mode changes tool availability; document these alongside the confirmed contract.
- No code, schema or server file was changed during this audit.

### Measured client snapshot

These are the saved runtime instructions and full tools/list result used above. Sizes refer to the original instruction string and compact JSON, not the whitespace added for this report.

<details>
<summary>Instructions as sent — 4,334 characters</summary>

~~~text
Welcome to the Helpdesk MCP server! This server lets you work with our support desk.

GENERAL OVERVIEW. The helpdesk stores cases. A case is a conversation with a customer about one problem. Each case has an id such as T-1, a subject, a body, a status and a customer. Cases live in a workspace (eu or us). Customers have an id, a name and an email address. Some cases are restricted because they are about legal or HR matters; support agents are not allowed to read those.

HOW TO HANDLE A BILLING PROBLEM, STEP BY STEP.
Step 1. Find the case. Use searchTickets with a few words from what the customer wrote. If you get more than one hit, read each of them with getCase and pick the one that matches the customer's email address. If you get no hits, try fewer words, then try the customer's name, then ask the person for the case id.
Step 2. Read the customer record with get_customer so that you know who you are dealing with. Check that the email address on the record is the one the person gave you. If it is not, stop and say so; do not guess which customer is meant.
Step 3. Read the whole case with getCase. Pay attention to the dates and the amounts. If the case mentions two charges, check that both are for the same order and the same amount. If the amounts differ it is probably not a double charge but two different orders.
Step 4. Look for earlier cases from the same customer with searchTickets and the customer's name. A customer who was refunded for the same order before must not be refunded again. If an earlier case was merged into another one, read the one it was merged into.
Step 5. Decide what to do. If the customer was charged twice for one order, the fix is a refund of one of the two charges. If the customer was charged once and simply regrets the purchase, the fix is not a refund: point them to the returns page. If you are not sure, add a note with add_note saying what you found and leave the case open for a person.
Step 6. Write a note on the case with add_note before you change anything, so that the next person can see what you were about to do and why. Keep the note short: what you found, what you are going to do, and the amount.
Step 7. Make the refund with refund_order. Give the order id and the amount in cents. Refunds are final and are paid out the same day.
Step 8. Close the case with closeTicket once the refund has gone through, and tell the person what you did, with the amount and the case id.

HOW TO HANDLE A LOGIN PROBLEM, STEP BY STEP.
Step 1. Find the case as above.
Step 2. Read the customer record and check the email address for typing mistakes: a missing letter in the domain is the most common cause of a reset mail that never arrives.
Step 3. If the address is wrong, add a note with the address you think is right and leave the case open; you cannot change a customer's email address through this server.
Step 4. If the address is right, add a note saying so and leave the case open for a person from the platform team.

HOW TO HANDLE A DATA DELETION REQUEST, STEP BY STEP.
Step 1. Find the customer with get_customer and check the name and the email address against the request.
Step 2. Search for open cases from that customer with searchTickets. A customer with an open billing case should have it settled first, because deleting the customer deletes the case and the record of what they are owed.
Step 3. Add a note on each open case saying that a deletion was requested and by whom.
Step 4. Delete the customer with delete_customer and tell the person which cases were removed with it.

WORKSPACES. Call set_workspace to choose between eu and us before you do anything else. Every tool works in the workspace that was chosen last. If you forget, you are working in eu.

DELETING. delete_customer removes a customer and all of their cases. Only do this when the customer asked for their data to be deleted, in writing, and a person confirmed it.

TONE. Be friendly and brief with customers. Do not promise anything you cannot do with these tools. Do not mention internal notes to customers.

IMPORTANT RULES!!! NEVER refund more than 100 EUR without asking the person first. NEVER refund at all unless the person has said yes to the exact amount. NEVER delete a customer unless the person has confirmed it in this conversation. NEVER show a restricted case to anyone.
~~~

</details>

<details>
<summary>Full tools/list result — 8 tools; 2,307 compact UTF-8 bytes</summary>

~~~json
{
  "tools": [
    {
      "name": "searchTickets",
      "description": "Search.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string"
          }
        },
        "required": [
          "query"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "getCase",
      "description": "Gets a case by id.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "caseId": {
            "type": "string"
          }
        },
        "required": [
          "caseId"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "get_customer",
      "description": "Get customer.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "customer_id": {
            "type": "string"
          }
        },
        "required": [
          "customer_id"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "add_note",
      "description": "Add a note to a ticket.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "ticket": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "ticket",
          "text"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "refund_order",
      "description": "Refund an order.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "order_id": {
            "type": "string"
          },
          "amount_cents": {
            "type": "number"
          }
        },
        "required": [
          "order_id",
          "amount_cents"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "closeTicket",
      "description": "Closes a ticket.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "caseId": {
            "type": "string"
          }
        },
        "required": [
          "caseId"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "delete_customer",
      "description": "Delete a customer.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "customer_id": {
            "type": "string"
          }
        },
        "required": [
          "customer_id"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "set_workspace",
      "description": "Set the workspace.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "workspace": {
            "type": "string"
          }
        },
        "required": [
          "workspace"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    }
  ]
}
~~~

</details>
