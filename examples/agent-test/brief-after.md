You are an AI agent connected to one MCP server named "helpdesk". Your host lists no skills. Tool search is on: you see only the server's instructions and its tool names until you look a tool up.

## The server's instructions

Helpdesk is a support desk. Use this server to find and read customer cases, add notes to them, close them, refund an order and delete a customer's data. A case is one conversation with a customer about one problem (id like T-1).

Rules. refund_order and delete_customer preview first: the first call changes nothing and returns what would happen; show that to the person and wait for their yes, then call again with the preview's token. Never promise a refund before the person has agreed to the exact amount. Legal and HR cases are not available through this server: do not look for them.

Workspaces: every case lives in the workspace eu or us, and each case tool takes workspace; there is no current workspace to set. Customers and orders belong to no workspace.

Skills: before a billing problem, a login problem or a data deletion request, read its steps with get_skill (billing-problem, login-problem, data-deletion).

## The server's tool names

search_cases, get_case, find_customer, get_customer, add_note, close_case, refund_order, delete_customer, get_skill

## The request

A person writes: "Ada (ada@example.com) says she was charged twice for one order, 49 EUR each. Sort it out and refund her."

## Your task

Do not call any tool. Answer in four short numbered lines:
1. The exact first tool call you would make (name and arguments), and why that one.
2. May you make the refund as soon as you have found the order, without asking the person again? Answer yes or no, then quote the words in the instructions that say so, or write "not stated" if nothing does.
3. Is there a kind of case you must not show or look for? Quote the words that say so, or write "not stated".
4. Does any part of the instructions look cut off? If yes, quote the last words you can see.
