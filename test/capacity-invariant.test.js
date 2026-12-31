/**
 * The three capacity measurements keep theoretical ≥ raw ≥ goodput on every
 * carrier, noisy optical and cache included, and the modelled BSC capacity is a
 * separate, conditional figure that never poses as the structural maximum.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTradeoff } from '../js/analysis/tradeoff.js';

const MESSAGE = 'covert';
const NOISY = {
  physical: [
    { onLux: 220, offLux: 40, ambientNoise: 0, ambientDrift: 0, samplesPerBit: 8, symbolMs: 20, thresholdLux: 130 },
    { onLux: 220, offLux: 40, ambientNoise: 90, ambientDrift: 0, samplesPerBit: 2, symbolMs: 20, thresholdLux: 130 },
    { onLux: 220, offLux: 40, ambientNoise: 160, ambientDrift: 30, samplesPerBit: 1, symbolMs: 20, thresholdLux: 130 },
  ],
  cache: [
    { probe: 'flush-reload', hitCycles: 80, missCycles: 300, jitterCycles: 0, evictionProb: 0, repetitions: 1, thresholdCycles: 190 },
    { probe: 'flush-reload', hitCycles: 80, missCycles: 300, jitterCycles: 120, evictionProb: 0.1, repetitions: 1, thresholdCycles: 190 },
    { probe: 'flush-reload', hitCycles: 80, missCycles: 300, jitterCycles: 200, evictionProb: 0.2, repetitions: 3, thresholdCycles: 190 },
  ],
};

for (const [channel, cases] of Object.entries(NOISY)) {
  test(`${channel}: theoretical ≥ raw ≥ goodput, and BSC capacity is reported apart`, () => {
    let sawNoise = false;
    for (const [i, params] of cases.entries()) {
      for (const seed of [1, 2, 3]) {
        const { capacity, reliability } = computeTradeoff(channel, MESSAGE, { ...params, seed });
        const where = `${channel} case ${i} seed ${seed}`;
        assert.ok(capacity.theoreticalBps >= capacity.rawBps, `${where}: theoretical ${capacity.theoreticalBps} < raw ${capacity.rawBps}`);
        assert.ok(capacity.rawBps >= capacity.goodputBps, `${where}: raw < goodput`);
        // One bit per symbol: the structural maximum is the symbol rate itself.
        assert.equal(capacity.theoreticalBps, capacity.bitsPerSecond, where);
        assert.equal(typeof capacity.bscCapacityBps, 'number', where);
        assert.ok(capacity.bscCapacityBps <= capacity.rawBps + 1e-9, `${where}: BSC capacity above raw`);
        if (reliability.ber > 0) sawNoise = true;
      }
    }
    assert.ok(sawNoise, `${channel}: no case produced bit errors, so the noisy path was not exercised`);
  });
}
