const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const sqlite3 = require('/usr/local/lib/node_modules/n8n/node_modules/sqlite3');
const { hash } = require('/usr/local/lib/node_modules/n8n/node_modules/bcryptjs');

const dbPath = process.env.N8N_DB_PATH || '/home/node/.n8n/database.sqlite';
const ownerEmail = process.env.N8N_ADMIN_EMAIL || '';
const ownerPassword = process.env.N8N_ADMIN_PASSWORD || '';
const ownerFirstName = process.env.N8N_ADMIN_FIRST_NAME || 'Admin';
const ownerLastName = process.env.N8N_ADMIN_LAST_NAME || 'Demo';
const workflowPath = process.env.N8N_WORKFLOW_FILE || '/seed/finance-demo-webhook.json';
const workflowId = '82e3cbe0-6cc7-4d45-8bd0-2dd65d84a0e2';

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!ownerEmail || !ownerPassword) {
  console.log('n8n owner seed skipped: missing N8N_ADMIN_EMAIL or N8N_ADMIN_PASSWORD');
  process.exit(0);
}

if (!fs.existsSync(path.dirname(dbPath))) {
  fail(`n8n owner seed failed: missing directory for ${dbPath}`);
}

async function waitForDb() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (fs.existsSync(dbPath)) return;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  fail(`n8n owner seed failed: database file not found at ${dbPath}`);
}

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

async function main() {
  await waitForDb();
  const passwordHash = await hash(ownerPassword, 10);
  const now = new Date().toISOString();

  const db = new sqlite3.Database(dbPath);
  let ownerId;

  try {
    const owner = await get(
      db,
      `SELECT id FROM "user" WHERE "roleSlug" = 'global:owner' ORDER BY "createdAt" ASC LIMIT 1`,
    );

    if (!owner) {
      fail('n8n owner seed failed: owner shell user not found');
    }
    ownerId = owner.id;

    await run(
      db,
      `UPDATE "user"
       SET "email" = ?, "firstName" = ?, "lastName" = ?, "password" = ?, "disabled" = 0,
           "mfaEnabled" = 0, "lastActiveAt" = ?, "updatedAt" = ?
       WHERE "id" = ?`,
      [ownerEmail, ownerFirstName, ownerLastName, passwordHash, now, now, owner.id],
    );

    await run(
      db,
      `INSERT INTO "settings" ("key", "value", "loadOnStartup")
       VALUES ('userManagement.isInstanceOwnerSetUp', 'true', 0)
       ON CONFLICT("key") DO UPDATE SET "value" = 'true'`,
    );

    console.log(`n8n owner seeded for ${ownerEmail}`);
  } finally {
    db.close();
  }

  const cleanupDb = new sqlite3.Database(dbPath);
  try {
    const existingRows = await new Promise((resolve, reject) => {
      cleanupDb.all(
        `SELECT "id" FROM "workflow_entity"
         WHERE "name" = 'Finance Demo Intent' OR "id" IN (?, 'finance-demo-intent')`,
        [workflowId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        },
      );
    });
    for (const existing of existingRows) {
      await run(cleanupDb, `DELETE FROM "webhook_entity" WHERE "workflowId" = ?`, [existing.id]);
      await run(cleanupDb, `DELETE FROM "shared_workflow" WHERE "workflowId" = ?`, [existing.id]);
      await run(cleanupDb, `DELETE FROM "workflow_entity" WHERE "id" = ?`, [existing.id]);
    }
  } finally {
    cleanupDb.close();
  }

  execFileSync('n8n', ['import:workflow', '--input', workflowPath, '--userId', ownerId], {
    stdio: 'inherit',
  });

  execFileSync('n8n', ['publish:workflow', '--id', workflowId], {
    stdio: 'inherit',
  });

  console.log('n8n workflow imported for finance-demo');
}

main().catch((error) => fail(`n8n owner seed failed: ${error.message}`));
