/*
The fork CLI of the package this file is copied into, as bin/fork.js (FORK-CLI.md, section 6, "What
ships where")
*/
import * as entry from '../entries/web-component.ts'
import { main } from '../cli/main.ts'

void main(entry, new URL('../package.json', import.meta.url))
