import { createInterface } from 'node:readline'

/*
Questions for a person at a terminal. The CLI asks only when stdin is a TTY and `--json` isn't passed
(FORK-CLI.md, section 7). Questions go to stderr, so stdout carries only the result. Enter takes the
default. The terminal is opened when the first question is asked, so a command that needs none never
reads stdin.
*/
export interface Prompter {
  choose(question: string, choices: string[], defaultChoice: string): Promise<string>
  text(question: string, defaultText: string): Promise<string>
  confirm(question: string, defaultYes: boolean): Promise<boolean>
  close(): void
}

export class PromptCancelled extends Error {}

export function createPrompter(input: NodeJS.ReadableStream, output: NodeJS.WritableStream): Prompter {
  let rl: ReturnType<typeof createInterface> | null = null
  const lines: string[] = [] // answers typed or piped before their question was asked
  let waiting: ((line: string | null) => void) | null = null
  let closed = false

  function open(): void {
    rl = createInterface({ input, output, terminal: Boolean((output as { isTTY?: boolean }).isTTY) })
    rl.on('line', (line) => {
      if (waiting) {
        const resolve = waiting
        waiting = null
        resolve(line)
      } else {
        lines.push(line)
      }
    })
    rl.on('close', () => {
      closed = true
      if (waiting) {
        const resolve = waiting
        waiting = null
        resolve(null)
      }
    })
  }

  function ask(question: string): Promise<string> {
    if (!rl && !closed) {
      open()
    }
    output.write(question)
    return new Promise((resolve, reject) => {
      const answer = (line: string | null) => {
        if (line === null) {
          output.write('\n')
          reject(new PromptCancelled('Cancelled'))
        } else {
          resolve(line.trim())
        }
      }
      if (lines.length) {
        answer(lines.shift()!)
      } else if (closed) {
        answer(null)
      } else {
        waiting = answer
      }
    })
  }

  return {
    async choose(question, choices, defaultChoice) {
      for (;;) {
        const answer = await ask(`${question} (${choices.join(', ')}) [${defaultChoice}]: `)
        if (!answer) {
          return defaultChoice
        }
        const index = Number(answer)
        if (Number.isInteger(index) && index >= 1 && index <= choices.length) {
          return choices[index - 1]
        }
        if (choices.includes(answer)) {
          return answer
        }
        output.write(`Pick one of: ${choices.join(', ')}\n`)
      }
    },
    async text(question, defaultText) {
      return (await ask(`${question} [${defaultText}]: `)) || defaultText
    },
    async confirm(question, defaultYes) {
      for (;;) {
        const answer = (await ask(`${question} ${defaultYes ? '[Y/n]' : '[y/N]'}: `)).toLowerCase()
        if (!answer) {
          return defaultYes
        }
        if (answer === 'y' || answer === 'yes') {
          return true
        }
        if (answer === 'n' || answer === 'no') {
          return false
        }
        output.write('Answer y or n\n')
      }
    },
    close() {
      closed = true
      rl?.close()
    },
  }
}
