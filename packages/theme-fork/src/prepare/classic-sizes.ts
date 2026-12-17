/*
Classic reads its sizes and shapes from `--fc-classic-*` variables, which its theme.css declares.
A Tailwind fork gets no theme.css, so each run of classes that reads one becomes the plain
utilities for its default, applied in order (theming/PIPELINE.md, "Classic's Size Variables").

The one table of these defaults: theming/'s Tailwind fork templates are compiled with it too (its
*-simple-tailwind.tsx files, from the plain-CSS *-simple.tsx ones). The tests run it over the
plain-CSS templates and compare with the Tailwind ones, so a variable added or changed in either
place without the other fails them. Only Classic has size variables: the other themes' sizes are
plain utilities already.
*/
export const CLASSIC_SIZES_TO_PLAIN: [variables: string, utilities: string][] = [
  // toolbar
  ['text-(length:--fc-classic-toolbar-title-font-size) leading-[calc(2/1.5)]', 'text-2xl'],
  ['font-(--fc-classic-toolbar-title-font-weight)', 'font-bold'],
  ['gap-(--fc-classic-toolbar-gap)', 'gap-3'],
  ['gap-(--fc-classic-toolbar-view-gap)', 'gap-5'],
  ['p-(--fc-classic-toolbar-borderless-padding)', 'px-3'],
  ['p-(--fc-classic-toolbar-padding)', ''], // no padding by default

  // buttons
  ['text-(length:--fc-classic-button-font-size) leading-[calc(1.25/0.875)]', 'text-sm'],
  ['p-(--fc-classic-button-padding)', 'px-3 py-2'],
  ['p-(--fc-classic-icon-button-padding)', 'px-2.5 py-2'],
  ['rounded-(--fc-classic-button-radius)', 'rounded-[4px]'],
  ['first:rounded-s-(--fc-classic-button-radius)', 'first:rounded-s-[4px]'],
  ['last:rounded-e-(--fc-classic-button-radius)', 'last:rounded-e-[4px]'],
  ['opacity-(--fc-classic-button-disabled-opacity)', 'opacity-65'],

  // view. no corners by default
  ['rounded-t-(--fc-classic-view-radius)', ''],
  ['rounded-b-(--fc-classic-view-radius)', ''],
  ['text-(length:--fc-classic-day-header-font-size) leading-[calc(1.25/0.875)]', 'text-sm'],
  ['text-(length:--fc-classic-day-number-font-size) leading-[calc(1.25/0.875)]', 'text-sm'],
  ['p-(--fc-classic-day-number-padding)', 'p-1'],
  ['text-(length:--fc-classic-slot-header-font-size) leading-[calc(1.25/0.875)]', 'text-sm'],
  ['border-t-(length:--fc-classic-now-line-width)', 'border-t'],
  ['border-s-(length:--fc-classic-now-line-width)', 'border-s'],

  // events
  ['text-(length:--fc-classic-event-font-size) leading-[calc(1/0.75)]', 'text-xs'],
  ['text-(length:--fc-classic-more-link-font-size) leading-[calc(1/0.75)]', 'text-xs'],
  ['font-(--fc-classic-block-event-title-font-weight)', ''], // inherits the event's weight by default
  ['rounded-(--fc-classic-event-radius)', 'rounded-sm'],
  ['rounded-s-(--fc-classic-event-radius)', 'rounded-s-sm'],
  ['rounded-e-(--fc-classic-event-radius)', 'rounded-e-sm'],
  ['rounded-t-(--fc-classic-event-radius)', 'rounded-t-sm'],
  ['rounded-b-(--fc-classic-event-radius)', 'rounded-b-sm'],
  ['py-(--fc-classic-event-padding)', 'py-px'],
  ['px-(--fc-classic-event-padding)', 'px-px'],
  ['mx-(--fc-classic-event-margin-inline)', 'mx-0.5'],
  ['ms-(--fc-classic-event-margin-inline)', 'ms-0.5'],
  ['me-(--fc-classic-event-margin-inline)', 'me-0.5'],
  ['mb-(--fc-classic-event-margin-bottom)', 'mb-px'],
  ['border-[calc(var(--fc-classic-small-dot-width)/2)]', 'border-4'],
  ['border-[calc(var(--fc-classic-large-dot-width)/2)]', 'border-[5px]'],

  // popover. overflow-hidden is only for the corners
  [
    'rounded-(--fc-classic-popover-radius) overflow-hidden [box-shadow:var(--fc-classic-popover-shadow)]',
    'shadow-md',
  ],
]
