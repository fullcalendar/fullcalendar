<!--
Pulse's content markup for the Vue forks that @fullcalendar/theme-fork writes: the JSX of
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
  (textPart.type === 'day' && info.isToday)
    ? joinClassNames(
        'first:-ms-1 last:-me-1 size-7 rounded-full font-semibold',
        'flex flex-row items-center justify-center',
        info.hasNavLink
          ? `${tertiaryPressableGroupClass} ${outlineWidthGroupFocusClass} ${outlineOffsetClass} ${tertiaryOutlineColorClass}`
          : tertiaryClass,
      )
    : 'text-(--fc-pulse-muted-foreground)',
)

const getDayCellTopPartClass = (info: DayCellInfo, textPart: DayCellInfo['textParts'][number]) => joinClassNames(
  'whitespace-pre',
  (textPart.type === 'day' && info.isToday)
    ? joinClassNames(
        'rounded-full font-semibold',
        'flex flex-row items-center justify-center',
        info.isNarrow
          ? 'size-5'
          : 'size-6 first:-ms-1 last:-me-1',
        info.hasNavLink
          ? `${tertiaryPressableGroupClass} ${outlineWidthGroupFocusClass} ${outlineOffsetClass} ${tertiaryOutlineColorClass}`
          : tertiaryClass,
      )
    : (info.monthText ? 'text-(--fc-pulse-foreground)' : 'text-(--fc-pulse-muted-foreground)'),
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
      xmlns="http://www.w3.org/2000/svg"
      :class="[
        secondaryButtonIconClass,
        name === 'prev'
          ? 'rotate-90 [[dir=rtl]_&]:-rotate-90'
          : '-rotate-90 [[dir=rtl]_&]:rotate-90',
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
      <polyline points="6 9 12 15 18 9" />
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

  <template #dayHeaderContent="info">
    <template v-if="info.inPopover || !info.dayNumberText || !info.isToday">{{ info.text }}</template>
    <template v-else>
      <span
        v-for="(textPart, i) in info.textParts"
        :key="i"
        :class="getDayHeaderPartClass(info, textPart)"
      >{{ textPart.value }}</span>
    </template>
  </template>

  <template #dayCellTopContent="info">
    <template v-if="!info.isToday">{{ info.text }}</template>
    <template v-else>
      <span
        v-for="(textPart, i) in info.textParts"
        :key="i"
        :class="getDayCellTopPartClass(info, textPart)"
      >{{ textPart.value }}</span>
    </template>
  </template>

  <template #popoverCloseContent>
    <svg
      xmlns="http://www.w3.org/2000/svg"
      :class="popoverCloseIconClass"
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
      xmlns="http://www.w3.org/2000/svg"
      :class="getExpanderIconClass(info)"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  </template>
</template>
