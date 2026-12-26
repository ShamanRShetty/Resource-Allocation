// Node 24 strips erasable types directly. The CommonJS entry points need no build step.
const { z }: typeof import('zod') = require('zod');

const face = z
  .object({
    FACE_MATCH_STRONG: z.coerce.number().positive().default(0.45),
    FACE_MATCH_WEAK: z.coerce.number().positive().default(0.58)
  })
  .refine((env) => env.FACE_MATCH_STRONG < env.FACE_MATCH_WEAK, { path: ['FACE_MATCH_WEAK'] });

const environment = z
  .object({
    MONGO_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\/.+/),
    JWT_SECRET: z.string().refine((value) => value.trim().length >= 32),
    MFA_KEY: z
      .string()
      .base64()
      .length(44)
      .refine((v) => Buffer.from(v, 'base64').length === 32)
      .optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    FRONTEND_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
    MAPBOX_API_KEY: z.string().optional(),
    NODE_ENV: z.string().default('development')
  })
  .and(face);

type Settings = import('zod').infer<typeof environment>;

function readEnvironment(source: NodeJS.ProcessEnv = process.env): Settings {
  const result = environment.safeParse(source);
  if (!result.success) {
    const keys = result.error.issues.map((issue) => issue.path.join('.'));
    throw new Error('Invalid configuration for ' + keys.join(', '));
  }
  return result.data;
}

// Standalone biometric helpers and tests do not require a database URI.
function faceThresholds() {
  const { FACE_MATCH_STRONG, FACE_MATCH_WEAK } = face.parse(process.env);
  return { strongThreshold: FACE_MATCH_STRONG, weakThreshold: FACE_MATCH_WEAK };
}

module.exports = { readEnvironment, faceThresholds };
