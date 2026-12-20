// C13 / X39: automatic update with backup, rollback, and doctor-readable receipt.
// Opt-out via LITGROK_NO_AUTO_UPDATE=1 or `litgrok config autoUpdate off`.

import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { readConfigValue } from './config-command.mjs';

const DEFAULT_REGISTRY_URL = 'https://registry.npmjs.org/@litfamily%2flitgrok/latest';

export function receiptPath(env = process.env) {
  return join(env.HOME || env.USERPROFILE || homedir(), '.grok', 'litgrok-update-receipt.json');
}

export function readUpdateReceipt(env = process.env) {
  const path = receiptPath(env);
  if (!existsSync(path)) return null;
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink()) return null;
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeReceipt(env, receipt) {
  const path = receiptPath(env);
  mkdirSync(dirname(path), { recursive: true });
  const tmp = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
  try {
    writeFileSync(tmp, `${JSON.stringify(receipt, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    renameSync(tmp, path);
  } catch (error) {
    try { unlinkSync(tmp); } catch { /* ignore */ }
    throw error;
  }
}

function isNewer(latest, current) {
  if (!/^\d+\.\d+\.\d+$/u.test(String(latest ?? '')) || !/^\d+\.\d+\.\d+$/u.test(String(current ?? ''))) return false;
  const a = latest.split('.').map(Number);
  const b = current.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

export function autoUpdateDisabled(env = process.env) {
  if (Object.hasOwn(env, 'LITGROK_NO_AUTO_UPDATE') && env.LITGROK_NO_AUTO_UPDATE !== '0' && env.LITGROK_NO_AUTO_UPDATE !== '') return true;
  return readConfigValue(env, 'autoUpdate') === 'off';
}

// `installed` is the version running now. A receipt about an older version (an update the user has since passed by
// installing by hand) says nothing worth advising, so it gives no line.
export function formatUpdateReceiptLine(env = process.env, installed = null) {
  const receipt = readUpdateReceipt(env);
  if (!receipt || typeof receipt.status !== 'string') return null;
  if (installed !== null && isNewer(installed, receipt.toVersion ?? receipt.fromVersion)) return null;
  if (receipt.status === 'installed') {
    return `AUTO_UPDATE: installed ${receipt.toVersion ?? 'latest'} (${receipt.at ?? 'unknown time'})`;
  }
  if (receipt.status === 'rolled-back') {
    return `AUTO_UPDATE: rolled-back from ${receipt.toVersion ?? 'latest'} (${receipt.reason ?? 'unknown error'}) — fix: litgrok update`;
  }
  if (receipt.status === 'rollback-failed') {
    return `AUTO_UPDATE: rollback-failed (${receipt.reason ?? 'unknown error'}) — run litgrok update by hand before relying on LitGrok`;
  }
  if (receipt.status === 'failed') {
    return `AUTO_UPDATE: failed (${receipt.reason ?? 'unknown error'}) — fix: litgrok update`;
  }
  return null;
}

export async function performAutoUpdate({
  env = process.env,
  currentVersion,
  targetDir,
  fetchFn = globalThis.fetch,
  applyUpdate,
  registryUrl = DEFAULT_REGISTRY_URL,
} = {}) {
  if (autoUpdateDisabled(env)) return { status: 'skipped' };
  let latest;
  try {
    const response = await fetchFn(registryUrl, { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`registry answered ${response.status}`);
    latest = (await response.json())?.version;
  } catch (error) {
    const receipt = {
      schema: 'litgrok.update-receipt/v1',
      status: 'failed',
      fromVersion: currentVersion,
      reason: error instanceof Error ? error.message : String(error),
      at: new Date().toISOString(),
    };
    writeReceipt(env, receipt);
    return receipt;
  }
  if (!isNewer(latest, currentVersion)) return { status: 'current', version: currentVersion };

  const backupDir = join(tmpdir(), `litgrok-autoupd-bak-${randomUUID()}`);
  const hadTarget = targetDir && existsSync(targetDir);
  if (hadTarget) cpSync(targetDir, backupDir, { recursive: true });

  try {
    if (typeof applyUpdate === 'function') await applyUpdate(targetDir, latest);
    const receipt = {
      schema: 'litgrok.update-receipt/v1',
      status: 'installed',
      fromVersion: currentVersion,
      toVersion: latest,
      at: new Date().toISOString(),
    };
    writeReceipt(env, receipt);
    return receipt;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    try {
      if (hadTarget) {
        rmSync(targetDir, { recursive: true, force: true });
        cpSync(backupDir, targetDir, { recursive: true });
      }
      const receipt = {
        schema: 'litgrok.update-receipt/v1',
        status: 'rolled-back',
        fromVersion: currentVersion,
        toVersion: latest,
        reason,
        at: new Date().toISOString(),
      };
      writeReceipt(env, receipt);
      return receipt;
    } catch (rollbackError) {
      const receipt = {
        schema: 'litgrok.update-receipt/v1',
        status: 'rollback-failed',
        fromVersion: currentVersion,
        toVersion: latest,
        reason: `${reason}; rollback error: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`,
        at: new Date().toISOString(),
      };
      writeReceipt(env, receipt);
      return receipt;
    }
  } finally {
    rmSync(backupDir, { recursive: true, force: true });
  }
}
