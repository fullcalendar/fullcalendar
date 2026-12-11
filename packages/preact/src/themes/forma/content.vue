<!--
Forma's content markup for the Vue forks that @fullcalendar/theme-fork writes: the JSX of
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
  info.isToday && 'font-bold',
  info.isNarrow ? 'text-base' : 'text-lg',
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
      :class="[
        secondaryButtonIconClass,
        name === 'prev'
          ? 'rotate-90 [[dir=rtl]_&]:-rotate-90'
          : '-rotate-90 [[dir=rtl]_&]:rotate-90',
      ]"
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path d="M15.8527 7.64582C16.0484 7.84073 16.0489 8.15731 15.854 8.35292L10.389 13.8374C10.1741 14.0531 9.82477 14.0531 9.60982 13.8374L4.14484 8.35292C3.94993 8.15731 3.95049 7.84073 4.1461 7.64582C4.34171 7.4509 4.65829 7.45147 4.85321 7.64708L9.99942 12.8117L15.1456 7.64708C15.3406 7.45147 15.6571 7.4509 15.8527 7.64582Z" />
    </svg>
    <svg
      v-else-if="name === 'prevYear' || name === 'nextYear'"
      :class="[
        secondaryButtonIconClass,
        name === 'prevYear'
          ? '[[dir=rtl]_&]:rotate-180'
          : 'rotate-180 [[dir=rtl]_&]:rotate-0',
      ]"
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path d="M11.3544 15.8527C11.1594 16.0484 10.8429 16.0489 10.6472 15.854L5.16276 10.389C4.94705 10.1741 4.94705 9.82477 5.16276 9.60982L10.6472 4.14484C10.8429 3.94993 11.1594 3.95049 11.3544 4.1461C11.5493 4.34171 11.5487 4.65829 11.3531 4.85321L6.18851 9.99942L11.3531 15.1456C11.5487 15.3406 11.5493 15.6571 11.3544 15.8527ZM15.3534 15.8527C15.1585 16.0484 14.8419 16.0489 14.6463 15.854L9.16178 10.389C8.94607 10.1741 8.94607 9.82477 9.16178 9.60982L14.6463 4.14484C14.8419 3.94993 15.1585 3.95049 15.3534 4.1461C15.5483 4.34171 15.5477 4.65829 15.3521 4.85321L10.1875 9.99942L15.3521 15.1456C15.5477 15.3406 15.5483 15.6571 15.3534 15.8527Z" />
    </svg>
  </template>

  <template #dayHeaderContent="info">
    <div
      v-if="info.isToday"
      class="absolute top-0 inset-x-0 border-t-4 border-(--fc-forma-primary) pointer-events-none"
    ></div>
    <div
      v-if="info.dayNumberText"
      :class="getDayNumberClass(info)"
    >{{ info.dayNumberText }}</div>
    <div
      v-if="info.weekdayText"
      class="text-xs"
    >{{ info.weekdayText }}</div>
  </template>

  <template #popoverCloseContent>
    <svg
      :class="popoverCloseIconClass"
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path d="M4.08859 4.21569L4.14645 4.14645C4.32001 3.97288 4.58944 3.9536 4.78431 4.08859L4.85355 4.14645L10 9.293L15.1464 4.14645C15.32 3.97288 15.5894 3.9536 15.7843 4.08859L15.8536 4.14645C16.0271 4.32001 16.0464 4.58944 15.9114 4.78431L15.8536 4.85355L10.707 10L15.8536 15.1464C16.0271 15.32 16.0464 15.5894 15.9114 15.7843L15.8536 15.8536C15.68 16.0271 15.4106 16.0464 15.2157 15.9114L15.1464 15.8536L10 10.707L4.85355 15.8536C4.67999 16.0271 4.41056 16.0464 4.21569 15.9114L4.14645 15.8536C3.97288 15.68 3.9536 15.4106 4.08859 15.2157L4.14645 15.1464L9.293 10L4.14645 4.85355C3.97288 4.67999 3.9536 4.41056 4.08859 4.21569L4.14645 4.14645L4.08859 4.21569Z" />
    </svg>
  </template>

  <template #resourceExpanderContent="info">
    <svg
      :class="getExpanderIconClass(info)"
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path d="M15.8527 7.64582C16.0484 7.84073 16.0489 8.15731 15.854 8.35292L10.389 13.8374C10.1741 14.0531 9.82477 14.0531 9.60982 13.8374L4.14484 8.35292C3.94993 8.15731 3.95049 7.84073 4.1461 7.64582C4.34171 7.4509 4.65829 7.45147 4.85321 7.64708L9.99942 12.8117L15.1456 7.64708C15.3406 7.45147 15.6571 7.4509 15.8527 7.64582Z" />
    </svg>
  </template>
</template>
