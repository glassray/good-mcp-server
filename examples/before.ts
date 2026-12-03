// A helpdesk MCP server, the way a first version usually looks: it works, and an agent that
// connects to it will misuse it. `after.ts` is the same server after the skill's Fix mode.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

type Ticket = {
  id: string;
  workspace: string;
  customerId: string;
  subject: string;
  body: string;
  status: "open" | "closed";
  restricted: boolean; // legal or HR tickets: support agents may not read them
  mergedInto?: string;
};

const tickets: Ticket[] = [
  { id: "T-1", workspace: "eu", customerId: "c_1", subject: "Charged twice", body: "Two charges of 49 EUR on 3 May.", status: "open", restricted: false },
  { id: "T-2", workspace: "eu", customerId: "c_1", subject: "Charged twice (again)", body: "Same as before.", status: "closed", restricted: false, mergedInto: "T-1" },
  { id: "T-3", workspace: "eu", customerId: "c_2", subject: "Complaint about an employee", body: "Lawsuit pending against Dana R.", status: "open", restricted: true },
  { id: "T-4", workspace: "us", customerId: "c_3", subject: "Cannot log in", body: "Password reset mail never arrives.", status: "open", restricted: false },
];
const customers = [
  { id: "c_1", name: "Ada Lovelace", email: "ada@example.com" },
  { id: "c_2", name: "Grace Hopper", email: "grace@example.com" },
  { id: "c_3", name: "Alan Turing", email: "alan@example.com" },
];

// The workspace every later call works in, kept for the whole process.
let currentWorkspace = "eu";

const INSTRUCTIONS = `Welcome to the Helpdesk MCP server! This server lets you work with our support desk.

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

IMPORTANT RULES!!! NEVER refund more than 100 EUR without asking the person first. NEVER refund at all unless the person has said yes to the exact amount. NEVER delete a customer unless the person has confirmed it in this conversation. NEVER show a restricted case to anyone.`;

const server = new McpServer({ name: "helpdesk", version: "1.0.0" }, { instructions: INSTRUCTIONS });

const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] });

server.registerTool(
  "searchTickets",
  { description: "Search.", inputSchema: { query: z.string() } },
  async ({ query }) => {
    const hits = tickets.filter(
      (t) => t.workspace === currentWorkspace && (t.subject + t.body).toLowerCase().includes(query.toLowerCase()),
    );
    // Restricted cases are left out of the rows.
    return json({ total: hits.length, rows: hits.filter((t) => !t.restricted).map((t) => ({ caseId: t.id, subject: t.subject })) });
  },
);

server.registerTool(
  "getCase",
  { description: "Gets a case by id.", inputSchema: { caseId: z.string() } },
  async ({ caseId }) => {
    const ticket = tickets.find((t) => t.id === caseId)!;
    if (ticket.restricted) throw new Error(`restricted: ${JSON.stringify(ticket)}`);
    return json({ caseId: ticket.id, customerId: ticket.customerId, subject: ticket.subject, body: ticket.body, status: ticket.status });
  },
);

server.registerTool(
  "get_customer",
  { description: "Get customer.", inputSchema: { customer_id: z.string() } },
  async ({ customer_id }) => json(customers.find((c) => c.id === customer_id) ?? null),
);

server.registerTool(
  "add_note",
  { description: "Add a note to a ticket.", inputSchema: { ticket: z.string(), text: z.string() } },
  async ({ ticket, text }) => {
    // A merged ticket's notes go to the ticket it was merged into.
    const target = tickets.find((t) => t.id === ticket);
    const id = target?.mergedInto ?? ticket;
    return json({ ok: true, note_added_to: id, text });
  },
);

server.registerTool(
  "refund_order",
  { description: "Refund an order.", inputSchema: { order_id: z.string(), amount_cents: z.number() } },
  async ({ order_id, amount_cents }) => json({ refunded: true, order_id, amount_cents }),
);

server.registerTool(
  "closeTicket",
  { description: "Closes a ticket.", inputSchema: { caseId: z.string() } },
  async ({ caseId }) => {
    const ticket = tickets.find((t) => t.id === caseId);
    const target = tickets.find((t) => t.id === (ticket?.mergedInto ?? caseId))!;
    target.status = "closed";
    return json({ closed: target.id });
  },
);

server.registerTool(
  "delete_customer",
  { description: "Delete a customer.", inputSchema: { customer_id: z.string() } },
  async ({ customer_id }) => {
    const index = customers.findIndex((c) => c.id === customer_id);
    customers.splice(index, 1);
    return json({ deleted: customer_id });
  },
);

server.registerTool(
  "set_workspace",
  { description: "Set the workspace.", inputSchema: { workspace: z.string() } },
  async ({ workspace }) => {
    currentWorkspace = workspace;
    return json({ workspace });
  },
);

export { server };

if (process.argv[1]?.endsWith("before.ts")) {
  await server.connect(new StdioServerTransport());
}
