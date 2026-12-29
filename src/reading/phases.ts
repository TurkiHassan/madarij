export const phases = {
  before: 'القياس القبلي',
  after: 'القياس البعدي',
  followup: 'متابعة الاحتفاظ',
} as const
export type Phase = keyof typeof phases
