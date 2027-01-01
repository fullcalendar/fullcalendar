import { LocaleInput } from '../datelib/locale'

export default {
  code: 'ko',
  prevText: '이전',
  nextText: '다음',
  prevYearText: '이전 연도',
  nextYearText: '다음 연도',
  todayText: '오늘',
  yearText: '연도',
  monthText: '월',
  weekTextLong: '주',
  weekTextShort: '주',
  dayText: '일',
  listText: '일정',
  allDayText: '종일',
  timedText: '시간 지정 일정',
  moreLinkText(n) {
    return `+${n}개 더보기`
  },
  noEventsText: '일정이 없습니다',
  prevHint: '이전 $0',
  nextHint: '다음 $0',
  todayHint(unitText, unit) {
    return (unit === 'day') ? '오늘' : `이번 ${unitText}`
  },
  viewHint(unitText) {
    return `${unitText} 보기`
  },
  viewChangeHint: '보기 변경',
  navLinkHint: '$0로 이동',
  moreLinkHint(eventCnt) {
    return `일정 ${eventCnt}개 더 보기`
  },
  closeHint: '닫기',
  eventsHint: '일정',
} as LocaleInput
