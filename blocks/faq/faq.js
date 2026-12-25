/*
 * FAQ (Design C): questions and answers from a record field, as fourseasons.com shows them (an
 * accordion). Native <details>, so it opens without script and keyboard and screen readers know it.
 * Rows (all optional):
 *   source | the record field with the questions (default faq); e.g. weddingFaq on a hotel page
 *   record | the record (default: the page's record)
 *   title  | the heading (default: the field's placeholder label)
 * Nothing renders when the record has no questions.
 */
import {
  normalizePath, pageRecordPath, getRecord, watch, labels, markRecord, markField,
} from '../../scripts/records.js';
import { h, readRows, text } from '../../scripts/ui.js';

export default async function decorate(block) {
  const cfg = readRows(block);
  const field = text(cfg.source) || 'faq';
  const path = normalizePath(cfg.record?.querySelector('a')?.getAttribute('href') || text(cfg.record)) || pageRecordPath();
  const title = text(cfg.title);
  block.replaceChildren();
  if (!path) return;
  markRecord(block, path);

  await watch(() => [path], async () => {
    const d = (await getRecord(path))?.data;
    // keep each question's index in the record, so the editors' pointers address the right one
    const items = (d?.[field] || []).map((q, i) => [q, i]).filter(([q]) => q?.question && q?.answer);
    if (!items.length) { block.replaceChildren(); return; }
    const l = await labels();
    block.replaceChildren(h('section', { class: 'faq-list', id: 'faq', 'aria-labelledby': 'faq-h' },
      h('h2', { class: 'faq-title', id: 'faq-h', 'data-anim': true }, title || l[field] || l.faq),
      h('div', { class: 'faq-items' }, items.map(([q, i]) => h('details', { class: 'faq-item' },
        h('summary', {}, markField(h('span', { class: 'faq-q' }, q.question), `${field}/${i}/question`)),
        markField(h('p', { class: 'faq-answer' }, q.answer), `${field}/${i}/answer`, { type: 'richtext' }))))));
  });
}
