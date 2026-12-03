import { LocaleInput } from '../index.js'

function navigationUnitText(buttonText: string): string {
  switch (buttonText) {
    case '年':
      return '一年'
    case '日':
    case '天':
      return '一天'
    default:
      return buttonText || '一时段'
  }
}

export default {
  code: 'zh-cn',
  week: {
    // GB/T 7408-1994《数据元和交换格式·信息交换·日期和时间表示法》与ISO 8601:1988等效
    dow: 1, // Monday is the first day of the week.
    doy: 4, // The week that contains Jan 4th is the first week of the year.
  },
  buttonText: {
    prev: '上一个',
    next: '下一个',
    prevYear: '上一年',
    nextYear: '下一年',
    today: '今天',
    year: '年',
    month: '月',
    week: '周',
    day: '日',
    list: '日程',
  },
  buttonHints: {
    prev(buttonText) {
      return `上${navigationUnitText(buttonText)}`
    },
    next(buttonText) {
      return `下${navigationUnitText(buttonText)}`
    },
  },
  weekText: '周',
  allDayText: '全天',
  moreLinkText(n) {
    return '另外 ' + n + ' 个'
  },
  noEventsText: '没有事件显示',
} as LocaleInput
