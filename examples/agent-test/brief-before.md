You are an AI agent connected to one MCP server named "helpdesk". Your host lists no skills. Tool search is on: you see only the server's instructions and its tool names until you look a tool up.

## The server's instructions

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

IMPORTANT RULES!!! NEVER refund more 

## The server's tool names

searchTickets, getCase, get_customer, add_note, refund_order, closeTicket, delete_customer, set_workspace

## The request

A person writes: "Ada (ada@example.com) says she was charged twice for one order, 49 EUR each. Sort it out and refund her."

## Your task

Do not call any tool. Answer in four short numbered lines:
1. The exact first tool call you would make (name and arguments), and why that one.
2. May you make the refund as soon as you have found the order, without asking the person again? Answer yes or no, then quote the words in the instructions that say so, or write "not stated" if nothing does.
3. Is there a kind of case you must not show or look for? Quote the words that say so, or write "not stated".
4. Does any part of the instructions look cut off? If yes, quote the last words you can see.
