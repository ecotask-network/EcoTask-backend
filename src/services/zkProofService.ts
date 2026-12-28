import crypto from 'crypto';

export interface GeofencePublicInputs {
  taskId: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  windowStartUnix: number;
  windowEndUnix: number;
}

/**
 * Builds a deterministic SHA-256 commitment over a task's geofence and time
 * window so a Noir or RISC Zero prover can prove inclusion without exposing
 * raw worker GPS coordinates on-chain or on public IPFS.
 */
export function buildGeofencePublicInputs(params: GeofencePublicInputs): {
  commitmentHex: string;
  publicInputsBuffer: Buffer;
} {
  if (params.radiusMeters <= 0) {
    throw new Error('radiusMeters must be positive');
  }
  if (params.windowEndUnix <= params.windowStartUnix) {
    throw new Error('windowEndUnix must be after windowStartUnix');
  }

  const canonical = JSON.stringify({
    taskId: params.taskId,
    centerLatMicro: Math.round(params.centerLat * 1e6),
    centerLngMicro: Math.round(params.centerLng * 1e6),
    radiusMeters: Math.round(params.radiusMeters),
    windowStartUnix: Math.floor(params.windowStartUnix),
    windowEndUnix: Math.floor(params.windowEndUnix),
  });

  const digest = crypto.createHash('sha256').update(canonical).digest();
  return {
    commitmentHex: digest.toString('hex'),
    publicInputsBuffer: digest,
  };
}
