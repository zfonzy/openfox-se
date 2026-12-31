import { z } from 'zod'
import type { Config, LlmBackend } from '../shared/types.js'

const backendSchema = z.enum(['vllm', 'sglang', 'ollama', 'llamacpp', 'unknown']).default('unknown')

const envSchema = z.object({
  // New env var name, with fallback to old name for backward compatibility
  OPENFOX_SE_LLM_URL: z.string().url().optional(),
  OPENFOX_SE_VLLM_URL: z.string().url().optional(),
  OPENFOX_SE_BACKEND: backendSchema,
  OPENFOX_SE_MODEL_NAME: z.string().default(''),
  OPENFOX_SE_MAX_CONTEXT: z.coerce.number().default(200000),
  OPENFOX_SE_PORT: z.coerce.number().default(10369),
  OPENFOX_SE_HOST: z.string().optional(),
  OPENFOX_SE_WORKDIR: z.string().optional(),
  OPENFOX_SE_DB_PATH: z.string().default('./openfox-se.db'),
  OPENFOX_SE_LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  OPENFOX_SE_REASONING_EFFORT: z.string().optional(),
  // Deprecated: use OPENFOX_SE_REASONING_EFFORT=none instead
  OPENFOX_SE_DISABLE_THINKING: z.coerce.boolean().default(false),
  OPENFOX_SE_LLM_TIMEOUT: z.coerce.number().default(300_000),
  OPENFOX_SE_LLM_IDLE_TIMEOUT: z.coerce.number().default(300_000),
  OPENFOX_SE_DEV: z.coerce.boolean().default(false),
  OPENFOX_SE_DISABLE_AUTO_SESSION_TITLE: z.coerce.boolean().optional(),
  OPENFOX_SE_DEFAULT_AGENT: z.string().optional(),
})

export function loadConfig(): Config {
  const env = envSchema.parse(process.env)

  // Use new env var, fall back to old one, then default
  const llmUrl = env.OPENFOX_SE_LLM_URL ?? env.OPENFOX_SE_VLLM_URL ?? 'http://localhost:8000/v1'

  // Workdir from env only (serve.ts will merge with global config)
  const workdir = env.OPENFOX_SE_WORKDIR ?? process.cwd()

  return {
    llm: {
      baseUrl: llmUrl,
      model: env.OPENFOX_SE_MODEL_NAME,
      timeout: env.OPENFOX_SE_LLM_TIMEOUT,
      idleTimeout: env.OPENFOX_SE_LLM_IDLE_TIMEOUT,
      backend: env.OPENFOX_SE_BACKEND as LlmBackend,
      ...(env.OPENFOX_SE_REASONING_EFFORT
        ? { reasoningEffort: env.OPENFOX_SE_REASONING_EFFORT }
        : env.OPENFOX_SE_DISABLE_THINKING
          ? { reasoningEffort: 'none' }
          : {}),
    },
    context: {
      maxTokens: env.OPENFOX_SE_MAX_CONTEXT,
      compactionThreshold: 0.85,
      compactionTarget: 0.6,
    },
    agent: {
      maxIterations: 10,
      maxConsecutiveFailures: 3,
      toolTimeout: 300_000,
    },
    server: {
      port: env.OPENFOX_SE_PORT,
      ...(env.OPENFOX_SE_HOST !== undefined ? { host: env.OPENFOX_SE_HOST } : {}),
    },
    database: {
      path: env.OPENFOX_SE_DB_PATH,
    },
    mode: env.OPENFOX_SE_DEV ? 'development' : 'production',
    workdir,
    ...(env.OPENFOX_SE_DISABLE_AUTO_SESSION_TITLE !== undefined
      ? { disableAutoSessionTitle: env.OPENFOX_SE_DISABLE_AUTO_SESSION_TITLE }
      : {}),
    ...(env.OPENFOX_SE_DEFAULT_AGENT !== undefined ? { defaultAgent: env.OPENFOX_SE_DEFAULT_AGENT } : {}),
  }
}

export type { Config }
