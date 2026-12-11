<!--
Monarch's content markup for the Vue forks that @fullcalendar/theme-fork writes: the JSX of
index.tsx's *Content options and SVG icons, as slots. Keep it rendering the same DOM as
the JSX, which theme-fork's render test checks. The script's declarations join index.tsx's, after
the theme's options, for the Angular forks' markup (content.angular.html) too. See
standard/packages/theme-fork/src/core/fragment.ts.
-->

<script lang="ts">
import { DayHeaderInfo } from '../../render-hook-misc'

/* Content
------------------------------------------------------------------------------------------------- */

const getDayNumberClass = (info: DayHeaderInfo) => joinClassNames(
  'm-0.5 rounded-full flex flex-row items-center justify-center',
  info.isNarrow
    ? 'size-7 text-base'
    : 'size-8 text-lg',
  info.isToday
    ? (info.hasNavLink ? tertiaryPressableGroupClass : tertiaryClass)
    : (info.hasNavLink && mutedHoverPressableGroupClass),
  info.hasNavLink && `${outlineWidthGroupFocusClass} ${outlineColorClass}`,
)

const popoverCloseIconClass = `size-5 ${mutedFgPressableGroupClass}`

const getExpanderIconClass = (info: { isExpanded: boolean }) => joinClassNames(
  `size-4 ${mutedFgPressableGroupClass}`,
  !info.isExpanded && '-rotate-90 [[dir=rtl]_&]:rotate-90',
)
</script>

<template>
  <template #buttonIconContent="{ name }">
    <svg
      v-if="name === 'prev' || name === 'next'"
      xmlns="http://www.w3.org/2000/svg"
      :class="[
        secondaryButtonIconClass,
        name === 'prev'
          ? 'rotate-90 [[dir=rtl]_&]:-rotate-90'
          : '-rotate-90 [[dir=rtl]_&]:rotate-90',
      ]"
      width="20"
      height="20"
      viewBox="80 -880 800 800"
      fill="currentColor"
    >
      <path d="M480-304 240-544l56-56 184 184 184-184 56 56-240 240Z" />
    </svg>
    <svg
      v-else-if="name === 'prevYear' || name === 'nextYear'"
      xmlns="http://www.w3.org/2000/svg"
      :class="[
        secondaryButtonIconClass,
        name === 'prevYear'
          ? '[[dir=rtl]_&]:rotate-180'
          : 'rotate-180 [[dir=rtl]_&]:rotate-0',
      ]"
      width="20"
      height="20"
      viewBox="80 -880 800 800"
      fill="currentColor"
    >
      <path d="M440-240 200-480l240-240 56 56-183 184 183 184-56 56Zm264 0L464-480l240-240 56 56-183 184 183 184-56 56Z" />
    </svg>
  </template>

  <template #rowEventBeforeContent="info">
    <svg
      v-if="!info.isStart && !info.isNarrow"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 800 2200"
      preserveAspectRatio="none"
      class="size-full rotate-180 [[dir=rtl]_&]:rotate-0 text-(--fc-event-color)"
    >
      <polygon points="0,0 66,0 800,1100 66,2200 0,2200" fill="currentColor" />
    </svg>
  </template>

  <template #rowEventAfterContent="info">
    <svg
      v-if="!info.isEnd && !info.isNarrow"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 800 2200"
      preserveAspectRatio="none"
      class="size-full [[dir=rtl]_&]:rotate-180 text-(--fc-event-color)"
    >
      <polygon points="0,0 66,0 800,1100 66,2200 0,2200" fill="currentColor" />
    </svg>
  </template>

  <template #dayHeaderContent="info">
    <div
      v-if="info.weekdayText"
      class="text-xs uppercase text-(--fc-monarch-muted-foreground)"
    >{{ info.weekdayText }}</div>
    <div
      v-if="info.dayNumberText"
      :class="getDayNumberClass(info)"
    >{{ info.dayNumberText }}</div>
  </template>

  <template #popoverCloseContent>
    <svg
      xmlns="http://www.w3.org/2000/svg"
      :class="popoverCloseIconClass"
      width="20"
      height="20"
      viewBox="80 -880 800 800"
      fill="currentColor"
    >
      <path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z" />
    </svg>
  </template>

  <template #resourceExpanderContent="info">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      :class="getExpanderIconClass(info)"
      width="20"
      height="20"
      viewBox="80 -880 800 800"
      fill="currentColor"
    >
      <path d="M480-304 240-544l56-56 184 184 184-184 56 56-240 240Z" />
    </svg>
  </template>
</template>
