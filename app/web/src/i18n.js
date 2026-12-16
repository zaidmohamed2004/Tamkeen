// Arabic and English labels for the shell. Pages use English text for the prototype; the shell,
// direction (RTL) and preferences show how language is handled once, at the app shell (ASR-2).
export const T = {
  en: { home: 'Home', network: 'Network', jobs: 'Jobs', applications: 'My applications', profile: 'Profile', settings: 'Accessibility', dashboard: 'Quota dashboard', quotaRules: 'Quota rules', post: 'Post a job', verify: 'Card verification', signout: 'Sign out', skip: 'Skip to main content' },
  ar: { home: 'الرئيسية', network: 'شبكتي', jobs: 'الوظائف', applications: 'طلباتي', profile: 'الملف المهني', settings: 'إعدادات الوصول', dashboard: 'لوحة النسبة', post: 'نشر وظيفة', verify: 'التحقق من البطاقة', signout: 'خروج', skip: 'انتقل إلى المحتوى' },
};
export const MENUS = {
  member: ['home', 'network', 'jobs', 'applications', 'profile', 'settings'],
  hr: ['dashboard', 'post', 'jobs', 'settings'],
  verifier: ['verify', 'settings'],
  admin: ['dashboard', 'quotaRules', 'settings'],
};
export const NEEDS = {
  screen_reader_software: 'Screen-reader software', step_free_access: 'Step-free access', accessible_toilet: 'Accessible toilet',
  written_instructions: 'Written instructions', sign_language_interpreter: 'Sign language interpreter', captioned_meetings: 'Captioned meetings',
  flexible_hours: 'Flexible hours', remote_work: 'Remote work', quiet_space: 'Quiet space', job_coach_support: 'Job coach support',
};
