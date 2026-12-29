import { AppShell } from '../components/AppShell'

const steps = [
  { title: 'أضف طلاب الصف', text: 'أدخل اسم الطالب أو الاسم الصفي المختصر وصفّه. يمكنك تعديل الملف أو أرشفته مع حفظ السجل.', link: '/app/students', label: 'قائمة الطلاب' },
  { title: 'حدّد هدفًا فرديًا', text: 'افتح ملف الطالب، وانتقل إلى الخطة الفردية. أضف هدفًا يحدد خط الأساس والمحك وتاريخ المراجعة.', link: '/app/students', label: 'ملفات الطلاب' },
  { title: 'نفّذ جلسة قراءة أو قياس', text: 'اختر الطالب والدرس. سلّم جهازك في وضع التلميذ أو أنشئ رمزًا لجهاز آخر. استخدم القياس القبلي قبل التدريب والبعدي بعده.', link: '/app/reading', label: 'دروس الفهم القرائي' },
  { title: 'راجع النتائج واطبع التقرير', text: 'راجع تقرير المهارات من قسم القراءة، أو افتح ملف الطالب لمراجعة الطلاقة والخطة الفردية.', link: '/app/reading', label: 'تقرير القراءة' },
]

export function GuidePage() {
  return (
    <AppShell title="دليل الاستخدام">
      <div className="reading-teacher">
        <header className="reading-hero"><div><h1>استخدام مدارج</h1><p>من إضافة الطالب إلى قياس تقدّمه.</p></div></header>
        <section className="reading-panel">
          <ol className="reading-guide-list">
            {steps.map((step, index) => <li key={step.title}><span>الخطوة {index + 1}</span><div>
              <h2>{step.title}</h2><p>{step.text}</p><a className="reading-button reading-secondary" href={'#' + step.link}>{step.label}</a>
            </div></li>)}
          </ol>
        </section>
        <section className="reading-panel">
          <h2>حسابك وبياناتك</h2>
          <p>احتفظ برمز الاستعادة خارج الجهاز، واستخدم صفحة الحساب لتغيير كلمة المرور وتصدير بيانات صفك.</p>
          <a className="reading-button reading-secondary" href="#/app/account">حساب المعلّم</a>
        </section>
      </div>
    </AppShell>
  )
}
