/**
 * Headless smoke test: loads the editor, reads the generated SQL, adds a table
 * and captures screenshots. Run against a dev server or production:
 *
 *   BASE_URL=https://schema.naerdev.ch node scripts/ui-check.mjs
 */
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:3008';
const outDir = process.env.SHOT_DIR ?? 'artifacts';

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1680, height: 1000 },
  colorScheme: 'dark',
  deviceScaleFactor: 1,
});
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));

const result = { baseUrl, ok: false, errors };

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.react-flow__node', { timeout: 20000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${outDir}/editor-dark.png` });

  result.tableCount = await page.locator('.react-flow__node').count();
  result.edgeCount = await page.locator('.react-flow__edge').count();

  // Select a column and inspect the properties panel.
  await page.locator('.react-flow__node').first().locator('.col-row').nth(1).click();
  await page.waitForTimeout(300);
  result.inspectorBreadcrumb = await page.locator('.breadcrumb').innerText();
  await page.screenshot({ path: `${outDir}/editor-column.png` });

  // Open the SQL drawer.
  await page.getByRole('button', { name: 'SQL', exact: true }).click();
  await page.waitForTimeout(800);
  const sqlText = await page.locator('.sql-code').innerText();
  result.checks = {
    createTable: sqlText.includes('CREATE TABLE users'),
    foreignKeys: sqlText.includes('ALTER TABLE'),
    compositeKey: sqlText.includes('PRIMARY KEY (post_id, tag_id)'),
    oneToOne: sqlText.includes('profiles_user_id_fkey'),
    cascade: sqlText.includes('ON DELETE CASCADE'),
    statements: (sqlText.match(/;/g) ?? []).length,
    sqlLength: sqlText.length,
  };
  result.sqlStatus = (await page.locator('.status-ok, .status-bad').innerText()).trim();
  await page.screenshot({ path: `${outDir}/editor-sql.png` });

  // Copy SQL to the clipboard and verify the toast.
  await page.getByRole('button', { name: 'Copy' }).click();
  await page.waitForTimeout(300);
  result.copyToast = await page.locator('.toast').first().innerText();

  // Close, switch to light theme.
  await page.getByRole('button', { name: 'Close SQL preview' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/editor-light.png` });

  // Add a table and check the node count grows.
  await page.getByRole('button', { name: 'New table' }).first().click();
  await page.waitForTimeout(700);
  result.tableCountAfterAdd = await page.locator('.react-flow__node').count();

  // Undo removes it again.
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForTimeout(400);
  result.tableCountAfterUndo = await page.locator('.react-flow__node').count();
  await page.screenshot({ path: `${outDir}/editor-light-added.png` });

  // Switch dialect and verify the preview changes.
  await page.getByRole('button', { name: 'SQL', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'MySQL' }).click();
  await page.waitForTimeout(500);
  const mysqlSql = await page.locator('.sql-code').innerText();
  result.mysql = {
    autoIncrement: mysqlSql.includes('AUTO_INCREMENT'),
    noSerial: !mysqlSql.includes(' serial '),
    mysqlHeader: mysqlSql.includes('MySQL'),
  };
  await page.screenshot({ path: `${outDir}/editor-sql-mysql.png` });

  result.ok =
    result.tableCount === 6 &&
    result.edgeCount === 6 &&
    result.checks.createTable &&
    result.checks.foreignKeys &&
    result.checks.compositeKey &&
    result.checks.cascade &&
    result.tableCountAfterAdd === 7 &&
    result.tableCountAfterUndo === 6 &&
    result.mysql.autoIncrement &&
    errors.length === 0;
} catch (error) {
  result.failure = error instanceof Error ? error.message : String(error);
} finally {
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  if (!result.ok) process.exitCode = 1;
}
