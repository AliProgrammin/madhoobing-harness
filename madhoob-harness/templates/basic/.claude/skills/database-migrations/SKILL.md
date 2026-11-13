---
name: database-migrations
description: Change a database schema or its data with no downtime and a way back - expand then contract, backfill in batches, a rollback for each step. Use when a ticket adds, renames or removes a table or a column, changes a type or an index, or moves data.
menu: changing a database schema or its data with no downtime, and a rollback for each step
order: 15
optional: true
harness: true
---

# Database migrations

A running app and its database change at different times. During a deploy, the old code and the
new code both run against one schema. Each migration must work with both.

## 1. Plan the change as expand, then contract

Never change a column in place. Split the change into steps that each deploy alone:

1. **Expand** - add the new table, column or index. The old code ignores it. A new column is
   nullable, or has a default that the database can add without a rewrite of the table.
2. **Write both** - the new code writes the old and the new shape.
3. **Backfill** - copy the old data into the new shape (step 3 below).
4. **Read new** - the code reads the new shape. The old shape still gets writes.
5. **Contract** - stop the writes to the old shape, then drop it in a later deploy.

A rename is an add, a copy and a drop. A type change is the same.

**Done when:** each step has its own migration file and its own deploy. Each one works with the
code before it and the code after it.

## 2. Keep each migration short

- Build an index without a lock on the table: `CREATE INDEX CONCURRENTLY` in PostgreSQL, the
  equivalent in the database of the project.
- Add a constraint as not valid, then validate it in a second statement.
- Set a lock timeout, so a migration that waits for a lock fails fast and does not stop the app.
- Do not mix a schema change and a data change in one migration.

**Done when:** no migration holds a lock that blocks the app for more than a few seconds.

## 3. Backfill in batches

Copy the data in batches of a fixed size, for example 1,000 rows, by primary key. Commit each
batch. Make the backfill safe to run again: it skips the rows that it already did. Log the
progress, and pause between batches when the database is busy.

**Done when:** the backfill can stop at any batch and continue, and a second run changes nothing.

## 4. Write the rollback of each step

Each migration has a down step, or a written reason why it has none (a drop of data). Before the
deploy, run up, down and up again on a copy of the data. A contract
step that drops data runs only after the read-new step was live and checked.

**Done when:** each step ran up, down and up again on a test database. The ticket names the
result.

## 5. Check it as the app sees it

Run the test suite against the migrated schema, and the app against the schema before the next
step. Take a backup before a step that drops or rewrites data, and name it in the ticket.
