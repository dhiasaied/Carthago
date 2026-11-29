// Road-control vocabulary in English and Arabic.
import { L } from './core.js';

export const VIOLATION_TEXT = {
  radar: ['Speeding (radar)', 'تجاوز السرعة (رادار)'],
  red: ['Red light run', 'عدم احترام الضوء الأحمر'],
  stop: ['STOP sign not respected', 'عدم احترام علامة قف'],
  wrongway: ['Wrong-way driving', 'السير في الاتّجاه المعاكس'],
  evasion: ['Police checkpoint evaded', 'رفض الامتثال لنقطة التفتيش'],
  toll: ['Toll evaded', 'عدم دفع معلوم الطريق السيّارة'],
  papers: ['Invalid documents', 'وثائق غير صالحة'],
};
export const violationLabel = (type) => { const t = VIOLATION_TEXT[type]; return t ? L(t[0], t[1]) : type; };

export const DOC_TEXT = {
  cin: ['National ID card', 'بطاقة التعريف الوطنية'],
  insurance: ['Car insurance', 'تأمين السيارة'],
  vt: ['Technical inspection', 'الفحص الفنّي'],
};
export const docName = (k) => L(DOC_TEXT[k][0], DOC_TEXT[k][1]);
