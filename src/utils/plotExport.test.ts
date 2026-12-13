import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSeriesCsv,
  computeZoomDomain,
  panDomain,
  scaleDomainAroundCenter,
  slugifyFilename,
} from './plotExport';

test('computeZoomDomain clamps and enforces minimum 2% span', () => {
  const [z0, z1] = computeZoomDomain(0, 100, 0.25, 0.75);
  assert.equal(z0, 25);
  assert.equal(z1, 75);

  // Reversed drag order still produces sorted domain
  const [r0, r1] = computeZoomDomain(0, 100, 0.8, 0.2);
  assert.equal(r0, 20);
  assert.equal(r1, 80);

  // Tiny click enforces 2% span
  const [m0, m1] = computeZoomDomain(0, 100, 0.5, 0.501);
  assert.ok(m1 - m0 >= 1.99 && m1 - m0 <= 2.01);
});

test('scaleDomainAroundCenter and panDomain clamp cleanly to full domain bounds', () => {
  const [zMin, zMax] = scaleDomainAroundCenter(0, 100, 0, 100, 0.5);
  assert.equal(zMin, 25);
  assert.equal(zMax, 75);

  const [pMin, pMax] = panDomain(0, 100, 25, 75, 1.0);
  assert.equal(pMin, 50);
  assert.equal(pMax, 100);

  const [leftMin, leftMax] = panDomain(0, 100, 25, 75, -1.0);
  assert.equal(leftMin, 0);
  assert.equal(leftMax, 50);
});

test('buildSeriesCsv and slugifyFilename format tabular scientific exports cleanly', () => {
  const csv = buildSeriesCsv('Time (s)', [
    { label: 'Signal A', points: [{ x: 0, y: 1.5 }, { x: 0.5, y: -0.25 }] },
    { label: 'Signal B', points: [{ x: 0, y: 2.0 }, { x: 0.5, y: 0.5 }] },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines[0], '"Time (s)","Signal A","Signal B"');
  assert.equal(lines[1], '0,1.5,2');
  assert.equal(lines[2], '0.5,-0.25,0.5');

  assert.equal(slugifyFilename('Welch PSD: White vs AR(1)!', 'png'), 'welch_psd_white_vs_ar_1.png');
});
