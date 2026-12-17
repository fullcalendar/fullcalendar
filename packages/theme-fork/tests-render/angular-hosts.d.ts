/*
The Angular hosts write-forks.ts writes and compiles (`#angular-hosts`, .forks/angular/out/hosts.js):
the stock theme's, the app's own template's, and one per fork, `host_<render case id>`
*/
import type { Type } from '@angular/core'

export declare const StockHost: Type<unknown>
export declare const OptionTemplateHost: Type<unknown>
