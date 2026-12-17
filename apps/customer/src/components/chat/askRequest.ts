// The words an "Isha asks" card sends: its parts joined in order, each
// question's part filled with the answer's words or left out when unanswered.
// Mirrors requestText in the server's bookingQuestions.js.
import type { AskCardData, AskQuestion } from './types';

export type AskAnswers = Record<string, string | null | undefined>;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A picked calendar day as a chip ("Tue 23 Dec") and as sent ("Tue, 23 Dec 2026") */
export function dayLabels(d: Date) {
  const chip = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return {
    chip,
    said: `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`,
  };
}

/** An answer, or the question's preselected default */
export function answerOf(q: AskQuestion, answers: AskAnswers) {
  return q.id in answers ? (answers[q.id] ?? null) : (q.default ?? null);
}

/** Required questions without an answer */
export function missingOf(card: AskCardData, answers: AskAnswers) {
  return (card.questions || []).filter((q) => !q.optional && !answerOf(q, answers));
}

export function askRequest(
  card: AskCardData,
  answers: AskAnswers,
  extraValues: Record<string, string> = {}
) {
  const said = (q: AskQuestion) => {
    const a = answerOf(q, answers);
    if (!a) return '';
    if (q.values && a in q.values) return q.values[a];
    return extraValues[a] ?? a;
  };
  return (card.parts || [])
    .map((part) => {
      if (!part.id) return part.text;
      const q = (card.questions || []).find((x) => x.id === part.id);
      if (!q) return part.text.includes('{}') ? '' : part.text;
      const words = said(q);
      return words ? part.text.replace('{}', words) : '';
    })
    .join('')
    .trim();
}
