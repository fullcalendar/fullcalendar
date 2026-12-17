<!--
Breezy's content markup for the Vue forks that @fullcalendar/theme-fork writes: the JSX of
index.tsx's *Content options and SVG icons, as slots. Keep it rendering the same DOM as
the JSX, which theme-fork's render test checks. The script's declarations join index.tsx's, after
the theme's options, for the Angular forks' markup (content.angular.html) too. See
standard/packages/theme-fork/src/core/fragment.ts.
-->

<script lang="ts">
/* Content
------------------------------------------------------------------------------------------------- */

const getDayHeaderPartClass = (info: DayHeaderInfo, textPart: DayHeaderInfo['textParts'][number]) => joinClassNames(
  'whitespace-pre',
  info.isNarrow ? 'text-xs' : 'text-sm',
  textPart.type === 'day'
    ? joinClassNames(
        'flex flex-row items-center',
        !info.isNarrow && 'font-semibold',
        (info.isToday && !info.inPopover)
          ? joinClassNames(
              'mx-0.5 rounded-full justify-center',
              info.isNarrow ? 'size-6' : 'size-8',
              info.hasNavLink
                ? `${primaryPressableGroupClass} ${outlineWidthGroupFocusClass} ${outlineOffsetClass} ${primaryOutlineColorClass}`
                : primaryClass,
            )
          : 'text-(--fc-breezy-strong-foreground)',
      )
    : 'text-(--fc-breezy-muted-foreground)',
)

const popoverCloseIconClass = `size-5 ${mutedFgPressableGroupClass}`

const getExpanderIconClass = (info: { isExpanded: boolean }) => joinClassNames(
  `size-5 ${mutedFgPressableGroupClass}`,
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
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path fill-rule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clip-rule="evenodd" />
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
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path fill-rule="evenodd" d="M4.72 9.47a.75.75 0 0 0 0 1.06l4.25 4.25a.75.75 0 1 0 1.06-1.06L6.31 10l3.72-3.72a.75.75 0 1 0-1.06-1.06L4.72 9.47Zm9.25-4.25L9.72 9.47a.75.75 0 0 0 0 1.06l4.25 4.25a.75.75 0 1 0 1.06-1.06L11.31 10l3.72-3.72a.75.75 0 0 0-1.06-1.06Z" clip-rule="evenodd" />
    </svg>
  </template>

  <template #dayHeaderContent="info">
    <template v-if="!info.dayNumberText && !info.inPopover">{{ info.text }}</template>
    <template v-else>
      <span
        v-for="(textPart, i) in info.textParts"
        :key="i"
        :class="getDayHeaderPartClass(info, textPart)"
      >{{ textPart.value }}</span>
    </template>
  </template>

  <template #popoverCloseContent>
    <svg
      :class="popoverCloseIconClass"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  </template>

  <template #resourceExpanderContent="info">
    <svg
      :class="getExpanderIconClass(info)"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path fill-rule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clip-rule="evenodd" />
    </svg>
  </template>
</template>
