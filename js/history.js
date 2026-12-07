// Sends a short processing summary to the BSOP History Google Sheet
// (HISTORY_URL in config.js). Runs in the background: it never delays or
// blocks processing, and a failed report doesn't affect the result.
//
// Each row: {step, picklist, city, result: 'OK'|'Failed'|'Skipped', details, error}
// Only file names, city, counts and error messages are sent – never names
// of recipients, wards or order details.

import { HISTORY_URL } from './config.js';

export const historyOn = !!HISTORY_URL;

function pageVersion() {
  return (document.querySelector('footer .version')?.textContent || '').replace(/^Version\s*/, '');
}

/**
 * @param {object[]} rows
 * @param {(msg: string, cls?: string) => void} [log]
 */
export function reportHistory(rows, log) {
  if (!HISTORY_URL || !rows.length) return;
  const body = JSON.stringify({ app: 'BSOP', version: pageVersion(), rows });
  // text/plain + no-cors keeps this a "simple" request that Google accepts
  // without a preflight; the reply can't be read, so only a network failure shows.
  fetch(HISTORY_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
    keepalive: body.length < 60000,
  }).catch(() => {
    if (log) log('(The processing summary could not be sent to the history sheet – no internet?)');
  });
}
