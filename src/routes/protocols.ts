import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { buildCctpBridgePlan, type CctpSourceChain } from '../services/cctpService.js';
import { buildGeofencePublicInputs } from '../services/zkProofService.js';

const router = Router();

const cctpPlanSchema = z.object({
  sourceChain: z.enum(['ethereum', 'base', 'arbitrum', 'optimism', 'polygon']),
  destinationWallet: z.string().regex(/^G[A-Z2-7]{55}$/),
  amountUsdcMicros: z.string().regex(/^\d+$/),
  taskId: z.string().min(1).max(128).optional(),
});

const zkCommitmentSchema = z.object({
  taskId: z.string().min(1).max(128),
  centerLat: z.number().min(-90).max(90),
  centerLng: z.number().min(-180).max(180),
  radiusMeters: z.number().positive().max(100_000),
  windowStartUnix: z.number().int().nonnegative(),
  windowEndUnix: z.number().int().positive(),
});

router.post('/sponsor/cctp-plan', (req: Request, res: Response) => {
  const parsed = cctpPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: 'invalid request body', details: parsed.error.flatten() });
  }
  try {
    const plan = buildCctpBridgePlan({
      sourceChain: parsed.data.sourceChain as CctpSourceChain,
      destinationWallet: parsed.data.destinationWallet,
      amountUsdcMicros: parsed.data.amountUsdcMicros,
      ...(parsed.data.taskId ? { taskId: parsed.data.taskId } : {}),
    });
    return res.json(plan);
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'failed to build CCTP plan',
    });
  }
});

router.post('/proofs/zk-commitment', (req: Request, res: Response) => {
  const parsed = zkCommitmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: 'invalid request body', details: parsed.error.flatten() });
  }
  try {
    const { commitmentHex } = buildGeofencePublicInputs(parsed.data);
    return res.json({ commitmentHex });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'failed to build ZK commitment',
    });
  }
});

export default router;
