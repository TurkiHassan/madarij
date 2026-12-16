import type { Criterion, QuizItem, SkillKit } from './skills'

const diagnostic = 'https://www.moe.gov.sa/media/uploads/28/280b03d4d6e6a6d2d776a6a934d8c764a0837ad6f6dc7765cdaff6b7354007e8.pdf'
const intermediateGuide = 'https://www.moe.gov.sa/media/uploads/2c/2c54ba8ebc30f4a056cd7b515c6cf35fc6df4f05363e82fec4a806ed4eb098a4.pdf'

type Pilot = {
  criterion: Criterion
  explanation: string
  practice: QuizItem[]
  assessment: QuizItem[]
}

const digits = new Intl.NumberFormat('ar-SA', { useGrouping: false })
function arithmetic(a: number, b: number, operation: '+' | '−'): QuizItem {
  const result = operation === '+' ? a + b : a - b
  const choices = [result, result + 1, result === 0 ? 2 : result - 1]
  const answer = (a + b) % choices.length
  const options = [...choices.slice(choices.length - answer), ...choices.slice(0, choices.length - answer)]
  return { prompt: `ما ناتج ${digits.format(a)} ${operation} ${digits.format(b)}؟`, options: options.map((value) => digits.format(value)), answer }
}

function mathPilot(num: number, page: number, text: string, explanation: string,
  operation: '+' | '−', practice: [number, number][], assessment: [number, number][]): Pilot {
  return {
    criterion: {
      code: `r${num}/1`, grade: 1, num, domain: 'math', text, mastery: '80%',
      masteryNote: 'المحك المرجعي ٨ من ١٠. التقويم الرقمي تدريب مكافئ في المحك العددي، والأسئلة من إعداد مدارج.',
      source: { url: `${diagnostic}#page=${page}`, label: `الاختبارات التشخيصية للرياضيات · صفحة PDF ${page}` },
    },
    explanation,
    practice: practice.map(([a, b]) => arithmetic(a, b, operation)),
    assessment: assessment.map(([a, b]) => arithmetic(a, b, operation)),
  }
}

const passages = [
  'نظّم طلاب المدرسة حملة لتقليل الهدر في المقصف. اقترحوا شراء ما يحتاجونه فقط، ووضعوا صندوقًا لإعادة تدوير العبوات. وفي نهاية الأسبوع انخفضت كمية النفايات.',
  'تتغير درجة حرارة ساحة المدرسة خلال النهار. تكون أبرد في الصباح، ثم تزداد حرارتها حين تسقط الشمس على أرضيتها. لذلك اختار الطلاب الظل عند ظهيرة الصيف.',
  'انقطع التيار في قاعة الاجتماع. أحضرت سارة مصباحًا يعمل بالبطارية، فتمكّن الفريق من مراجعة ملاحظاته حتى عاد التيار.',
  'جهّزت ليان مظلتها قبل الخروج. كانت الغيوم متراكمة والرياح تشتد، وبعد دقائق بدأ هطول المطر.',
  'اكتشف فريق الإذاعة أن التسجيل مليء بالضوضاء، فانتقل إلى المكتبة وأعاد تسجيل المقدمة. وفي النسخة الثانية سُمعت الأصوات بوضوح.',
]

const item = (passage: string, prompt: string, options: string[], answer: number): QuizItem =>
  ({ passage, prompt, options, answer })

const middle: Pilot[] = [
  {
    criterion: { code: 'l1/7', grade: 7, num: 1, domain: 'vocab', text: 'تحديد الفكرة الرئيسة في نص قصير', mastery: '80%',
      masteryNote: 'محك مقترح للتجربة، ٤ من ٥.', source: { url: `${intermediateGuide}#page=116`, label: 'دليل معلم صعوبات التعلم للمتوسطة والثانوية · استراتيجيات فهم المقروء' } },
    explanation: 'اقرأ النص كله، وحدد ما يتحدث عنه، ثم اختر الجملة التي تجمع أهم التفاصيل.',
    practice: [item(passages[0], 'ما الفكرة الرئيسة؟', ['تقليل هدر المقصف', 'شراء العبوات', 'ترتيب الصناديق'], 0)],
    assessment: [
      item(passages[1], 'ما الفكرة الرئيسة؟', ['اختيار موعد دراسي', 'تغيّر حرارة الساحة خلال النهار', 'اتجاه الرياح صباحًا'], 1),
      item(passages[2], 'ما الفكرة الرئيسة؟', ['عدد أعضاء الفريق', 'توقيت الاجتماع', 'واصل الفريق عمله بحل بديل عند انقطاع التيار'], 2),
      item(passages[3], 'أي عنوان يلخص النص؟', ['الاستعداد للمطر', 'شراء مظلة جديدة', 'موعد العودة إلى البيت'], 0),
      item(passages[4], 'أي عبارة تجمع تفاصيل النص؟', ['المكتبة تبيع أجهزة تسجيل', 'حسّن الفريق التسجيل باختيار مكان هادئ', 'انتهى البرنامج الإذاعي مبكرًا'], 1),
      item('تبادل طلاب الفصل الكتب التي قرؤوها. كتب كل طالب بطاقة قصيرة عن كتابه، فأصبح زملاؤه قادرين على اختيار كتب أقرب لاهتماماتهم.', 'ما الفكرة الرئيسة؟', ['ألوان البطاقات', 'عدد كتب المكتبة', 'ساعد تبادل الكتب والآراء الطلاب في اختيار قراءاتهم'], 2),
    ],
  },
  {
    criterion: { code: 'l2/7', grade: 7, num: 2, domain: 'vocab', text: 'الاستدلال من قرائن النص', mastery: '80%',
      masteryNote: 'محك مقترح للتجربة، ٤ من ٥.', source: { url: `${intermediateGuide}#page=116`, label: 'دليل معلم صعوبات التعلم للمتوسطة والثانوية · استراتيجيات فهم المقروء' } },
    explanation: 'حدد القرينة التي ذكرها النص، ثم استنتج منها معنىً يدعمها. اسأل نفسك: ما الدليل؟',
    practice: [item(passages[3], 'ما الذي توقعته ليان؟', ['طلوع الشمس', 'هطول المطر', 'ازدياد الحر'], 1)],
    assessment: [
      item(passages[0], 'ما الذي يرجح أن الحملة نجحت؟', ['ازدادت كمية النفايات', 'صارت الساحة أوسع', 'انخفضت كمية النفايات'], 2),
      item(passages[1], 'لماذا اختار الطلاب الظل؟', ['ليبتعدوا عن حرارة الشمس', 'لتزداد حرارتهم', 'ليروا الغيوم بوضوح'], 0),
      item(passages[2], 'ما الذي جعل المصباح يعمل أثناء الانقطاع؟', ['مكان الاجتماع', 'اعتماده على البطارية', 'إضاءة النافذة'], 1),
      item(passages[4], 'لماذا أعاد الفريق التسجيل؟', ['لزيادة عدد المستمعين', 'لإضافة موسيقى', 'لتحسين وضوح الصوت'], 2),
      item('خرج أحمد من المكتبة يحمل الكتاب المطلوب. كان قد قرأ الفهرس قبل الاستعارة ووضع ورقة عند الصفحة التي تتناول موضوع بحثه.', 'لماذا وضع الورقة؟', ['ليعود بسرعة إلى المعلومات المطلوبة', 'ليغيّر عنوان الكتاب', 'ليحصي كل صفحات الكتاب'], 0),
    ],
  },
]

const pilots = [
  mathPilot(9, 172, 'جمع عددين في حدود ١٢', 'اجمع المجموعتين بالعد بدءًا من العدد الأكبر. عند ترتيب المسألة عموديًا، ضع الآحاد تحت الآحاد.', '+',
    [[3, 4], [6, 2], [4, 5]], [[1, 4], [2, 6], [3, 6], [5, 6], [6, 6], [3, 2], [1, 7], [4, 6], [3, 7], [5, 7]]),
  mathPilot(10, 173, 'طرح عددين في حدود ١٢', 'ابدأ بالعدد الكلي، واحذف منه المقدار المطلوب، ثم عدّ الباقي.', '−',
    [[8, 3], [7, 2], [12, 4]], [[8, 6], [11, 2], [6, 3], [9, 4], [12, 3], [6, 4], [10, 5], [7, 3], [8, 1], [12, 5]]),
  mathPilot(11, 174, 'جمع عدد مع الصفر', 'أضف مجموعة فارغة إلى مجموعة فيها عناصر. تبقى المجموعة الأولى بالعدد نفسه.', '+',
    [[3, 0], [0, 6], [9, 0]], [[0, 2], [4, 0], [0, 5], [7, 0], [0, 8], [6, 0], [0, 0], [10, 0], [0, 11], [12, 0]]),
  ...middle,
]

export const PILOT_CRITERIA = pilots.map(({ criterion }) => criterion)

function makeKit({ criterion, explanation, practice, assessment }: Pilot): SkillKit {
  const example = practice[0]
  return {
    code: criterion.code,
    slides: [
      { kind: 'intro', phase: 'تهيئة', title: criterion.text, body: explanation },
      { kind: 'passage', phase: 'نمذجة', title: 'مثال محلول',
        text: [example.passage, example.prompt, example.options[example.answer]].filter(Boolean).join('\n'), note: explanation },
      { kind: 'quiz', phase: 'تطبيق', title: 'جرّب بنفسك', question: [example.passage, example.prompt].filter(Boolean).join(' '),
        options: example.options, answer: example.answer, hint: explanation },
      { kind: 'wrap', phase: 'ختام', title: 'طبّق الخطوات', body: explanation, next: 'انتقل إلى النشاط ثم التقويم.' },
    ],
    activities: [{ id: `practice-${criterion.code.replace('/', '-')}`, title: criterion.text, blurb: explanation, items: practice }],
    assessment: { mode: 'mcq', title: `تقويم: ${criterion.text}`, passPct: 80, items: assessment },
  }
}

export const PILOT_KITS = Object.fromEntries(pilots.map((pilot) => [pilot.criterion.code, makeKit(pilot)]))
