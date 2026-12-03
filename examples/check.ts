// Checks that hold `after.ts` to the checklist, run against the server as a client sees it.
// Each one is something `before.ts` gets wrong.
//
//   npx tsx check.ts
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { server, SKILLS } from "./after.ts";

const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
await server.connect(serverSide);
const client = new Client({ name: "check", version: "0" });
await client.connect(clientSide);

/** Call a tool and give back whether it failed and what it said. */
const call = async (name: string, args: Record<string, unknown>) => {
  const result = (await client.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: Array<{ text: string }>;
  };
  const text = result.content[0]?.text ?? "";
  return { failed: result.isError === true, text, data: result.isError ? null : JSON.parse(text) };
};

// Items 1 and 2: the instructions as sent fit, and say the rules early.
const instructions = client.getInstructions() ?? "";
assert.ok(instructions.length <= 2_000, `instructions are ${instructions.length} characters`);
assert.ok(instructions.startsWith("Helpdesk is a support desk."));
assert.ok(instructions.indexOf("Rules.") < 400);

// Item 10: every tool says whether it only reads, and one that does not says whether it destroys.
const { tools } = await client.listTools();
const names = new Set(tools.map((t) => t.name));
for (const tool of tools) {
  assert.equal(typeof tool.annotations?.readOnlyHint, "boolean", tool.name);
  if (!tool.annotations?.readOnlyHint) assert.equal(typeof tool.annotations?.destructiveHint, "boolean", tool.name);
}
assert.equal(tools.find((t) => t.name === "refund_order")?.annotations?.openWorldHint, true);
// Item 5: one word and one style in the names.
assert.ok(tools.every((t) => /^[a-z]+(_[a-z]+)*$/.test(t.name)));
assert.ok(tools.every((t) => !t.name.includes("ticket")));

// Items 18 and 19: every tool a skill names is listed, and the tools a job starts with point to get_skill.
for (const [skill, steps] of Object.entries(SKILLS)) {
  for (const [, named] of steps.matchAll(/`([a-z_]+)`/g)) assert.ok(names.has(named!), `${skill} names ${named}`);
}
// The pointer sits in the first two sentences, where a client that cuts a description still shows it.
for (const start of ["search_cases", "find_customer", "refund_order", "delete_customer"]) {
  const firstTwo = (tools.find((t) => t.name === start)?.description ?? "").split(". ").slice(0, 2).join(". ");
  assert.ok(firstTwo.includes("get_skill"), start);
}
assert.ok((await call("get_skill", { skill: "constructor" })).failed);

// Item 7: an extra unknown argument next to valid ones is refused, and nothing was written.
assert.ok((await call("add_note", { workspace: "eu", case_id: "T-1", note: "x", ticket: "T-4" })).failed);
assert.equal((await call("get_case", { workspace: "eu", case_id: "T-1" })).data.notes_total, 0);
// An id is taken the way a person types it.
assert.equal((await call("get_case", { workspace: "eu", case_id: " t-1 " })).data.case_id, "T-1");

// Item 17: a tool does what it says. A note is kept, and an unknown id is an error, never another record.
assert.equal((await call("add_note", { workspace: "eu", case_id: "T-1", note: "Charged twice; refunding o_1." })).data.notes_total, 1);
assert.deepEqual((await call("get_case", { workspace: "eu", case_id: "T-1" })).data.notes, ["Charged twice; refunding o_1."]);
assert.ok((await call("delete_customer", { customer_id: "nope" })).failed);
assert.equal((await call("get_customer", { customer_id: "c_3" })).data.customer_name, "Alan Turing");

// Item 12: a refund previews first and acts only with the latest preview's token.
const refund = { order_id: "o_1", amount_cents: 4900 };
const first = await call("refund_order", refund);
assert.equal(first.data.preview, true);
const second = await call("refund_order", refund);
assert.ok((await call("refund_order", { ...refund, confirm_token: "made-up" })).failed);
// A newer preview replaced the older token, and a token is for its own order and amount only.
assert.ok((await call("refund_order", { ...refund, confirm_token: first.data.confirm_token })).failed);
assert.ok((await call("refund_order", { order_id: "o_2", amount_cents: 4900, confirm_token: second.data.confirm_token })).failed);
assert.ok((await call("refund_order", { order_id: "o_1", amount_cents: 100, confirm_token: second.data.confirm_token })).failed);
assert.equal((await call("refund_order", { ...refund, confirm_token: second.data.confirm_token })).data.changed, true);
// The other charge's preview now shows that its twin was refunded.
assert.deepEqual((await call("refund_order", { order_id: "o_2", amount_cents: 4900 })).data.would_refund.other_refunds, [{ order_id: "o_1", refunded_cents: 4900 }]);
// Item 4: "an order refunded before is not refunded again" is the tool's rule, not only the skill's.
assert.ok((await call("refund_order", { order_id: "o_1", amount_cents: 100 })).failed);

// Item 13: a read follows a merge and says so; search marks it; a write refuses and names the survivor.
assert.equal((await call("get_case", { workspace: "eu", case_id: "T-2" })).data.merged_from, "T-2");
const again = await call("search_cases", { workspace: "eu", query: "again charged" });
assert.deepEqual(again.data.cases, [{ case_id: "T-2", subject: "Charged twice (again)", status: "closed", merged_into: "T-1" }]);
const mergedWrite = await call("close_case", { workspace: "eu", case_id: "T-2" });
assert.ok(mergedWrite.failed && mergedWrite.text.includes("T-1"));

// Item 14: the restricted case is in no row, no count and no error text, and no write reaches it.
assert.deepEqual((await call("search_cases", { workspace: "eu", query: "lawsuit" })).data, { total: 0, cases: [] });
for (const tool of ["get_case", "close_case"]) {
  const hidden = await call(tool, { workspace: "eu", case_id: "T-3" });
  const missing = await call(tool, { workspace: "eu", case_id: "T-999" });
  assert.ok(hidden.failed);
  assert.equal(hidden.text.replace("T-3", "T-999"), missing.text, "a hidden case reads like a missing one");
}
// Its customer cannot be deleted here, so the case cannot be removed by deleting them.
const blocked = await call("delete_customer", { customer_id: "c_2" });
assert.ok(blocked.failed && !blocked.text.includes("T-3"));
assert.equal((await call("get_customer", { customer_id: "c_2" })).data.customer_name, "Grace Hopper");
// A case of another workspace is not reachable from this one.
assert.ok((await call("get_case", { workspace: "eu", case_id: "T-4" })).failed);

// Items 4 and 12: a delete is refused while a case is open, shows what goes, and takes its token once.
assert.ok((await call("delete_customer", { customer_id: "c_1" })).text.includes("T-1 (eu)"));
const stale = await call("delete_customer", { customer_id: "c_3" });
// What the preview showed changed (a refund on one of the orders): its token no longer confirms.
const o3 = await call("refund_order", { order_id: "o_3", amount_cents: 500 });
assert.equal((await call("refund_order", { order_id: "o_3", amount_cents: 500, confirm_token: o3.data.confirm_token })).data.changed, true);
assert.ok((await call("delete_customer", { customer_id: "c_3", confirm_token: stale.data.confirm_token })).failed);
const del = await call("delete_customer", { customer_id: "c_3" });
assert.deepEqual(del.data.would_delete, {
  customer_id: "c_3",
  customer_name: "Alan Turing",
  cases: [{ case_id: "T-4", workspace: "us", notes_total: 0 }],
  orders: [{ order_id: "o_3", amount_cents: 1500, refunded_cents: 500 }],
});
assert.deepEqual((await call("delete_customer", { customer_id: "c_3", confirm_token: del.data.confirm_token })).data, {
  changed: true,
  customer_id: "c_3",
  cases_deleted: 1,
  orders_deleted: 1,
});
assert.ok((await call("refund_order", { order_id: "o_3", amount_cents: 100 })).failed);

// Item 16: a failure is marked as one and says what to do next.
const notFound = await call("get_case", { workspace: "eu", case_id: "T-999" });
assert.ok(notFound.failed && notFound.text.includes("search_cases"));

console.log(`ok: ${tools.length} tools, instructions ${instructions.length} characters`);
