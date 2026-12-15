import { ThemeForkError, type ThemeForkErrorCode } from '../core/types.ts'

// The generator's codes plus CLI-specific failures
export type CliErrorCode =
  | ThemeForkErrorCode
  | 'OUTPUT_EXISTS'
  | 'VERSION_MISMATCH'
  | 'WRITE_FAILED'
  | 'INTERNAL_ERROR'

export class CliError extends Error {
  code: CliErrorCode
  files?: string[] // OUTPUT_EXISTS: the files already there

  constructor(code: CliErrorCode, message: string, files?: string[]) {
    super(message)
    this.code = code
    this.files = files
  }
}

/*
A generator's refusal, as the CLI reports it, with the same code. Anything else is rethrown
*/
export function toCliError(error: unknown): never {
  if (error instanceof ThemeForkError) {
    throw new CliError(error.code, error.message)
  }
  throw error
}
