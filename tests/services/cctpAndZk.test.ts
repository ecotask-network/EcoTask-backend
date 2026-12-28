import { buildCctpBridgePlan } from '../../src/services/cctpService';
import { buildGeofencePublicInputs } from '../../src/services/zkProofService';

describe('cctpService', () => {
  it('builds a valid Base -> Stellar CCTP bridge plan', () => {
    const plan = buildCctpBridgePlan({
      sourceChain: 'base',
      destinationWallet: 'GA3FBBH27QVJDJK6C52Y4B7QBBVALHYBW3HTUDQX2LCDILN7PFDFB5TK',
      amountUsdcMicros: 25_000_000n,
      taskId: 'task-42',
    });

    expect(plan.sourceDomain).toBe(6);
    expect(plan.destinationChain).toBe('stellar');
    expect(plan.amountUsdcMicros).toBe('25000000');
  });

  it('rejects invalid Stellar destination address', () => {
    expect(() =>
      buildCctpBridgePlan({
        sourceChain: 'ethereum',
        destinationWallet: '0x1234',
        amountUsdcMicros: '1000000',
      }),
    ).toThrow('Invalid Stellar destination wallet address');
  });
});

describe('zkProofService', () => {
  it('builds deterministic geofence commitment without exposing raw worker coordinates', () => {
    const a = buildGeofencePublicInputs({
      taskId: 'task-1',
      centerLat: 6.5244,
      centerLng: 3.3792,
      radiusMeters: 250,
      windowStartUnix: 1_700_000_000,
      windowEndUnix: 1_700_003_600,
    });
    const b = buildGeofencePublicInputs({
      taskId: 'task-1',
      centerLat: 6.5244,
      centerLng: 3.3792,
      radiusMeters: 250,
      windowStartUnix: 1_700_000_000,
      windowEndUnix: 1_700_003_600,
    });

    expect(a.commitmentHex).toBe(b.commitmentHex);
    expect(a.publicInputsBuffer.length).toBe(32);
  });
});
