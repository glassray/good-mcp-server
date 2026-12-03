// The helpdesk MCP server from `before.ts` after the skill's Fix mode. Same data, same jobs.
// What changed is what an agent can get wrong, and what happens when it does.
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

type Workspace = "eu" | "us";
type Case = {
  id: string;
  workspace: Workspace;
  customerId: string;
  subject: string;
  body: string;
  status: "open" | "closed";
  restricted: boolean; // legal or HR cases: this server never returns or changes them
  mergedInto?: string;
  notes: string[];
};
type Order = { id: string; customerId: string; amountCents: number; refundedCents: number };

const cases: Case[] = [
  { id: "T-1", workspace: "eu", customerId: "c_1", subject: "Charged twice", body: "Two charges of 49 EUR on 3 May.", status: "open", restricted: false, notes: [] },
  { id: "T-2", workspace: "eu", customerId: "c_1", subject: "Charged twice (again)", body: "Same as before.", status: "closed", restricted: false, mergedInto: "T-1", notes: [] },
  { id: "T-3", workspace: "eu", customerId: "c_2", subject: "Complaint about an employee", body: "Lawsuit pending against Dana R.", status: "open", restricted: true, notes: [] },
  { id: "T-4", workspace: "us", customerId: "c_3", subject: "Cannot log in", body: "Password reset mail never arrives.", status: "closed", restricted: false, notes: [] },
];
const customers = [
  { id: "c_1", name: "Ada Lovelace", email: "ada@example.com" },
  { id: "c_2", name: "Grace Hopper", email: "grace@example.com" },
  { id: "c_3", name: "Alan Turing", email: "alan@example.com" },
];
const orders: Order[] = [
  { id: "o_1", customerId: "c_1", amountCents: 4900, refundedCents: 0 },
  { id: "o_2", customerId: "c_1", amountCents: 4900, refundedCents: 0 },
  { id: "o_3", customerId: "c_3", amountCents: 1500, refundedCents: 0 },
];

/**
 * With HELPDESK_READ_ONLY set, only the tools that read are listed and served (item 9). The
 * switch fails closed: a value that is not clearly yes or no stops the server from starting, so
 * a typo can never leave the refund and delete tools on.
 */
const readOnlySetting = (process.env.HELPDESK_READ_ONLY ?? "").trim().toLowerCase();
if (!["", "0", "false", "no", "1", "true", "yes"].includes(readOnlySetting)) {
  throw new Error(`HELPDESK_READ_ONLY must be 1/true/yes or 0/false/no, not "${readOnlySetting}"`);
}
const READ_ONLY = ["1", "true", "yes"].includes(readOnlySetting);

/** The pointer the tools a job starts with carry, early, for a client that shows no instructions (items 8, 19). */
const SKILL_FIRST = READ_ONLY ? "" : " For a billing problem, a login problem or a data deletion request, read the steps with get_skill first.";

// Items 1 to 3: what the server is for, then the rules, then what sits between tools. The steps
// of each job are skills (get_skill). `check.ts` fails when this passes 2,000 characters.
export const INSTRUCTIONS = [
  READ_ONLY
    ? "Helpdesk is a support desk. This connection is read-only: use it to find and read customer cases and customers. A case is one conversation with a customer about one problem (id like T-1)."
    : "Helpdesk is a support desk. Use this server to find and read customer cases, add notes to them, close them, refund an order and delete a customer's data. A case is one conversation with a customer about one problem (id like T-1).",
  READ_ONLY
    ? "Rules. Nothing can be changed, refunded or deleted from here: say so when asked, and that the operator can start the server without HELPDESK_READ_ONLY to allow it. Legal and HR cases are not available through this server: do not look for them."
    : "Rules. refund_order and delete_customer preview first: the first call changes nothing and returns what would happen; show that to the person and wait for their yes, then call again with the preview's token. Never promise a refund before the person has agreed to the exact amount. Legal and HR cases are not available through this server: do not look for them.",
  "Workspaces: every case lives in the workspace eu or us, and each case tool takes workspace; there is no current workspace to set. Customers and orders belong to no workspace.",
  ...(READ_ONLY
    ? []
    : ["Skills: before a billing problem, a login problem or a data deletion request, read its steps with get_skill (billing-problem, login-problem, data-deletion)."]),
].join("\n\n");

/** The steps of each job. `check.ts` fails when one names a tool this server does not list. */
export const SKILLS: Record<string, string> = {
  "billing-problem":
    "1. Find the case with `search_cases`, or the customer with `find_customer` when you have their email. 2. Read the case with `get_case` and the customer with `get_customer`; check the email against what the person gave you. `get_customer` lists the customer's orders and what was already refunded on each; the refund preview shows their other refunds too. 3. Two charges for one order show as two orders of the same amount: refund one of them. One charge the customer regrets: no refund, point them to https://helpdesk.example.com/returns. Unsure: `add_note` and leave the case open. 4. `add_note` with what you found and what you will do. 5. `refund_order`: show its preview to the person, and confirm only after their yes. 6. `close_case` and tell the person the amount and the case id.",
  "login-problem":
    "1. Find the case with `search_cases` and read the customer with `get_customer`. 2. Check the email address for typing mistakes in the domain. 3. Wrong address: `add_note` with the address you think is right, leave the case open. 4. Right address: `add_note` saying so, leave the case open for the platform team.",
  "data-deletion":
    "1. Find the customer with `find_customer` and check name and email against the request. 2. `delete_customer` without a token: its preview lists the cases and orders that go with the customer. It refuses while a case is open: settle or close those first, with an `add_note` on each saying a deletion was requested and by whom. 3. Show the preview to the person, and confirm only after their yes.",
};

/** A failure whose message is written for the caller and returned as it is (item 16). */
class ToolError extends Error {}

/** Every result leaves here (item 6). A tool that changed something says `changed: true`. */
const ok = (value: Record<string, unknown>) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
});

const server = new McpServer({ name: "helpdesk", version: "2.0.0" }, { instructions: INSTRUCTIONS });

/** What a tool does to the world: decides its annotations and whether read-only mode lists it. */
type Kind = { changes: false } | { changes: true; destroys: boolean; reachesOutside?: boolean };

/**
 * Register one tool. The one place where unknown arguments are refused (item 7: a strict
 * schema, which the SDK checks before the handler), annotations are set (item 10), a read-only
 * server leaves out what changes things (item 9), and errors are made safe (item 16).
 */
const tool = <Shape extends z.ZodRawShape>(
  name: string,
  description: string,
  shape: Shape,
  kind: Kind,
  run: (args: z.infer<z.ZodObject<Shape>>) => Record<string, unknown>,
): void => {
  if (READ_ONLY && kind.changes) return;
  const annotations: ToolAnnotations = kind.changes
    ? { readOnlyHint: false, destructiveHint: kind.destroys, openWorldHint: kind.reachesOutside === true }
    : { readOnlyHint: true, openWorldHint: false };
  server.registerTool(name, { description, inputSchema: z.object(shape).strict(), annotations }, (async (
    args: z.infer<z.ZodObject<Shape>>,
  ) => {
    try {
      return ok(run(args));
    } catch (error) {
      if (error instanceof ToolError) return { isError: true, content: [{ type: "text" as const, text: error.message }] };
      console.error(error);
      return { isError: true, content: [{ type: "text" as const, text: "Something went wrong on the server. Read the record again before retrying." }] };
    }
  }) as never);
};

const workspace = z.enum(["eu", "us"]).describe("The workspace the case lives in: eu or us.");
/** An id as a person types or pastes it: trimmed, any letter case, at most 40 characters. */
const id = (what: string) => z.string().trim().min(1).max(40).describe(what);
const caseId = id("The case's id, as the helpdesk shows it (T-1).").transform((v) => v.toUpperCase());
const customerId = id("The customer's id (c_1), from get_case or find_customer.").transform((v) => v.toLowerCase());

/**
 * The case a caller may read, or an error. A restricted case, a case of another workspace and
 * an id that does not exist all give the same error, so none says a hidden case exists (item 14).
 */
const readableCase = (wanted: string, ws: Workspace): Case => {
  const found = cases.find((c) => c.id === wanted && c.workspace === ws && visible(c));
  if (!found) throw new ToolError(`There is no case ${wanted} in workspace ${ws}. Find cases with search_cases.`);
  return found;
};

/** The case a merged case ended up in, following every merge, when the caller may read it. */
const survivorOf = (merged: Case): Case | undefined => {
  let current: Case | undefined = merged;
  for (let hops = 0; current?.mergedInto && hops < 10; hops += 1) {
    const next: string = current.mergedInto;
    current = cases.find((c) => c.id === next && c.workspace === merged.workspace && !c.restricted);
  }
  return current && !current.mergedInto ? current : undefined;
};

/**
 * A case the caller may see: not restricted, and not merged into a case it may not see (such a
 * case would say a hidden one exists).
 */
const visible = (c: Case): boolean => !c.restricted && (!c.mergedInto || survivorOf(c) !== undefined);

/** The case a write acts on. A merged case is refused and its survivor named (item 13). */
const writableCase = (wanted: string, ws: Workspace): Case => {
  const found = readableCase(wanted, ws);
  if (!found.mergedInto) return found;
  const survivor = survivorOf(found)!;
  throw new ToolError(`Case ${wanted} was merged into ${survivor.id}. Nothing was changed; use ${survivor.id} if that is the case you mean.`);
};

/** How long a preview's token can be confirmed. */
const PREVIEW_TTL_MS = 15 * 60 * 1000;

/**
 * Previews waiting for their confirm (item 12). One per action and target: a new preview
 * replaces the older one. `shown` is what the preview told the person; the confirm is refused
 * when that is no longer true, so a yes never covers something the person did not see.
 */
const previews = new Map<string, { token: string; shown: string; expires: number }>();
const preview = (target: string, shown: string): string => {
  const token = randomUUID();
  previews.set(target, { token, shown, expires: Date.now() + PREVIEW_TTL_MS });
  return token;
};
const confirm = (target: string, shown: string, token: string): void => {
  const held = previews.get(target);
  if (!held || held.token !== token || held.shown !== shown || held.expires < Date.now()) {
    throw new ToolError("This confirm_token does not match the latest preview of this exact call, or what the preview showed has changed. Nothing was changed; call again without confirm_token for a new preview.");
  }
  previews.delete(target);
};
const confirmToken = z.string().max(100).optional().describe("The token from this call's preview. Leave out to get a preview.");

tool(
  "search_cases",
  `Find cases in one workspace whose subject or body contains every given word.${SKILL_FIRST} Returns 20 per page with each case's id, subject and status; read one in full with get_case.`,
  {
    workspace,
    query: z.string().trim().min(1).max(200).describe("Words to look for in the subject and body; a case must contain all of them."),
    offset: z.number().int().min(0).max(10_000).optional().describe("Where to start, from a result's next_offset. Leave out for the first page."),
  },
  { changes: false },
  ({ workspace: ws, query, offset = 0 }) => {
    const words = query.toLowerCase().split(/\s+/);
    // Restricted cases are left out of the search itself, so the total cannot count one.
    const hits = cases.filter((c) => {
      const text = `${c.subject} ${c.body}`.toLowerCase();
      return c.workspace === ws && visible(c) && words.every((w) => text.includes(w));
    });
    const page = hits.slice(offset, offset + 20);
    return {
      total: hits.length,
      cases: page.map((c) => ({
        case_id: c.id,
        subject: c.subject,
        status: c.status,
        ...(c.mergedInto ? { merged_into: survivorOf(c)!.id } : {}),
      })),
      ...(offset + page.length < hits.length ? { next_offset: offset + page.length } : {}),
    };
  },
);

tool(
  "get_case",
  "Read one case in full: subject, body, status, its customer's id and its 20 newest notes. A case that was merged into another returns the case it was merged into, and says so.",
  { workspace, case_id: caseId },
  { changes: false },
  ({ workspace: ws, case_id }) => {
    const asked = readableCase(case_id, ws);
    const found = asked.mergedInto ? survivorOf(asked)! : asked;
    return {
      case_id: found.id,
      ...(asked.mergedInto ? { merged_from: asked.id, note: `${asked.id} was merged into ${found.id}; this is ${found.id}.` } : {}),
      customer_id: found.customerId,
      subject: found.subject,
      body: found.body,
      status: found.status,
      notes_total: found.notes.length,
      notes: found.notes.slice(-20),
    };
  },
);

/** A customer as every tool returns one, with their orders and what is left to refund on each. */
const customerOut = (customer: (typeof customers)[number]) => ({
  customer_id: customer.id,
  customer_name: customer.name,
  email: customer.email,
  orders: orders
    .filter((o) => o.customerId === customer.id)
    .map((o) => ({ order_id: o.id, amount_cents: o.amountCents, refunded_cents: o.refundedCents })),
});

tool(
  "find_customer",
  `Find a customer by their email address, when that is what the person gave you.${SKILL_FIRST} Returns the customer with their orders.`,
  { email: z.string().trim().min(3).max(200).describe("The customer's email address.") },
  { changes: false },
  ({ email }) => {
    const customer = customers.find((c) => c.email.toLowerCase() === email.toLowerCase());
    if (!customer) throw new ToolError(`There is no customer with the email ${email}. Check the spelling with the person.`);
    return customerOut(customer);
  },
);

tool(
  "get_customer",
  "Read one customer by id: name, email address and their orders, with what was already refunded on each. Use it to check you have the right person before changing anything.",
  { customer_id: customerId },
  { changes: false },
  ({ customer_id }) => {
    const customer = customers.find((c) => c.id === customer_id);
    if (!customer) throw new ToolError(`There is no customer ${customer_id}. Take the id from get_case, or use find_customer with their email.`);
    return customerOut(customer);
  },
);

tool(
  "add_note",
  "Add an internal note to a case, for the next person who reads it. get_case returns a case's notes. Notes are never sent to the customer.",
  { workspace, case_id: caseId, note: z.string().trim().min(1).max(2000).describe("The note.") },
  { changes: true, destroys: false },
  ({ workspace: ws, case_id, note }) => {
    const found = writableCase(case_id, ws);
    found.notes.push(note);
    return { changed: true, case_id: found.id, notes_total: found.notes.length };
  },
);

tool(
  "close_case",
  "Close an open case. A closed case can be reopened in the helpdesk, so this needs no preview.",
  { workspace, case_id: caseId },
  { changes: true, destroys: false },
  ({ workspace: ws, case_id }) => {
    const found = writableCase(case_id, ws);
    if (found.status === "closed") throw new ToolError(`Case ${found.id} is already closed. Nothing was changed.`);
    found.status = "closed";
    return { changed: true, case_id: found.id, status: found.status };
  },
);

tool(
  "refund_order",
  "Refund an order, in part or in full: final, paid out the same day by the payment provider, once per order. Read the billing-problem steps with get_skill first. Two calls: without confirm_token it changes nothing and returns a preview and a token; show the preview to the person, and after their yes call again with the same arguments and confirm_token.",
  {
    order_id: id("The order's id (o_1), from get_customer.").transform((v) => v.toLowerCase()),
    amount_cents: z.number().int().positive().describe("The amount to refund, in cents."),
    confirm_token: confirmToken,
  },
  { changes: true, destroys: true, reachesOutside: true },
  ({ order_id, amount_cents, confirm_token }) => {
    const order = orders.find((o) => o.id === order_id);
    if (!order) throw new ToolError(`There is no order ${order_id}. Take the order id from get_customer.`);
    // The rule "an order refunded before is not refunded again" is here, not only in a skill.
    if (order.refundedCents > 0) throw new ToolError(`Order ${order_id} was already refunded (${order.refundedCents} cents). Nothing was changed; a second refund needs a person at the helpdesk.`);
    if (amount_cents > order.amountCents) throw new ToolError(`Order ${order_id} was ${order.amountCents} cents; ${amount_cents} is more than that. Nothing was changed.`);
    const customer = customers.find((c) => c.id === order.customerId);
    const shown = {
      order_id,
      amount_cents,
      customer_id: order.customerId,
      customer_name: customer?.name ?? null,
      order_amount_cents: order.amountCents,
      // The customer's other refunds: two orders of one amount, one already refunded, is the
      // double charge already settled.
      other_refunds: orders
        .filter((o) => o.customerId === order.customerId && o.id !== order.id && o.refundedCents > 0)
        .map((o) => ({ order_id: o.id, refunded_cents: o.refundedCents })),
    };
    const target = `refund:${order_id}`;
    if (confirm_token === undefined) {
      return {
        preview: true,
        would_refund: shown,
        confirm_token: preview(target, JSON.stringify(shown)),
        next: "Nothing was refunded. Show this to the person; after their yes, call refund_order again with the same arguments and this confirm_token.",
      };
    }
    confirm(target, JSON.stringify(shown), confirm_token);
    order.refundedCents = amount_cents;
    return { changed: true, order_id, refunded_cents: amount_cents };
  },
);

tool(
  "delete_customer",
  "Delete a customer with every case and order of theirs, in both workspaces, for good. Read the data-deletion steps with get_skill first. Only for a data deletion request the person has confirmed; refused while the customer has an open case. Two calls: without confirm_token it changes nothing and returns a preview (the customer, the cases and the orders that go) and a token; after the person's yes call again with confirm_token.",
  { customer_id: customerId, confirm_token: confirmToken },
  { changes: true, destroys: true },
  ({ customer_id, confirm_token }) => {
    const customer = customers.find((c) => c.id === customer_id);
    if (!customer) throw new ToolError(`There is no customer ${customer_id}. Nothing was changed.`);
    const theirs = cases.filter((c) => c.customerId === customer_id);
    // A customer with a case this server does not show is not deleted here at all: the caller
    // could otherwise remove a legal or HR case it may not read. The message does not say why,
    // but it differs from the other refusals, so it does tell a caller that this customer is
    // special. Left on purpose: the other choice is to let the delete through.
    if (theirs.some((c) => c.restricted)) {
      throw new ToolError(`Customer ${customer_id} cannot be deleted through this server. Nothing was changed; a helpdesk admin has to do it.`);
    }
    const open = theirs.filter((c) => c.status === "open");
    if (open.length > 0) {
      throw new ToolError(`Customer ${customer_id} has open cases: ${open.map((c) => `${c.id} (${c.workspace})`).join(", ")}. Nothing was changed; settle or close them first.`);
    }
    const theirOrders = orders.filter((o) => o.customerId === customer_id);
    const shown = {
      customer_id,
      customer_name: customer.name,
      // With what each holds, so a refund or a note after the preview voids its token.
      cases: theirs.map((c) => ({ case_id: c.id, workspace: c.workspace, notes_total: c.notes.length })),
      orders: theirOrders.map((o) => ({ order_id: o.id, amount_cents: o.amountCents, refunded_cents: o.refundedCents })),
    };
    const target = `delete_customer:${customer_id}`;
    if (confirm_token === undefined) {
      return {
        preview: true,
        would_delete: shown,
        confirm_token: preview(target, JSON.stringify(shown)),
        next: "Nothing was deleted. Show this to the person; after their yes, call delete_customer again with this confirm_token.",
      };
    }
    confirm(target, JSON.stringify(shown), confirm_token);
    customers.splice(customers.indexOf(customer), 1);
    for (const gone of theirs) cases.splice(cases.indexOf(gone), 1);
    for (const gone of theirOrders) orders.splice(orders.indexOf(gone), 1);
    return { changed: true, customer_id, cases_deleted: theirs.length, orders_deleted: theirOrders.length };
  },
);

if (!READ_ONLY) tool(
  "get_skill",
  `Read the steps for one job before its first tool call: ${Object.keys(SKILLS).join(", ")}. Leave skill out to list them.`,
  { skill: z.string().trim().max(40).optional().describe(`One of: ${Object.keys(SKILLS).join(", ")}.`) },
  { changes: false },
  ({ skill }) => {
    if (skill === undefined) return { skills: Object.keys(SKILLS) };
    if (!Object.hasOwn(SKILLS, skill)) throw new ToolError(`There is no skill named ${skill}. The skills are: ${Object.keys(SKILLS).join(", ")}.`);
    return { skill, steps: SKILLS[skill] };
  },
);

export { server };

if (process.argv[1]?.endsWith("after.ts")) {
  await server.connect(new StdioServerTransport());
}
