<!--
Classic's content markup for the Vue forks that @fullcalendar/theme-fork writes: the JSX of
index.tsx's *Content options and SVG icons, as slots. Keep it rendering the same DOM as
the JSX, which theme-fork's render test checks. The script's declarations join index.tsx's, after
the theme's options, for the Angular forks' markup (content.angular.html) too. See
standard/packages/theme-fork/src/core/fragment.ts.
-->

<template>
  <template #buttonIconContent="{ name }">
    <svg
      v-if="name === 'prev' || name === 'next'"
      xmlns="http://www.w3.org/2000/svg"
      :class="[
        buttonIconClass,
        name === 'prev'
          ? '[[dir=rtl]_&]:rotate-180'
          : 'rotate-180 [[dir=rtl]_&]:rotate-0',
      ]"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <polyline points="15 18 9 12 15 6" />
    </svg>
    <svg
      v-else-if="name === 'prevYear' || name === 'nextYear'"
      xmlns="http://www.w3.org/2000/svg"
      :class="[
        buttonIconClass,
        name === 'prevYear'
          ? '[[dir=rtl]_&]:rotate-180'
          : 'rotate-180 [[dir=rtl]_&]:rotate-0',
      ]"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <polyline points="11 17 6 12 11 7" />
      <polyline points="18 17 13 12 18 7" />
    </svg>
  </template>

  <template #popoverCloseContent>
    <svg
      xmlns="http://www.w3.org/2000/svg"
      class="size-5 text-sm not-group-hover:opacity-65"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  </template>

  <template #resourceExpanderContent="info">
    <svg
      v-if="info.isExpanded"
      xmlns="http://www.w3.org/2000/svg"
      :class="expanderIconClass"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <line x1="8" y1="12" x2="16" y2="12" />
    </svg>
    <svg
      v-else
      xmlns="http://www.w3.org/2000/svg"
      :class="expanderIconClass"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <line x1="12" y1="8" x2="12" y2="16" />
      <line x1="8" y1="12" x2="16" y2="12" />
    </svg>
  </template>
</template>
