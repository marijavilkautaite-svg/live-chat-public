// The answer pipeline — retrieval + the one AI call. The rule that keeps
// Doorbell trustworthy: the model answers ONLY from your published articles.
// If retrieval comes back empty or the model isn't confident, we say so and
// steer to a human instead of improvising. Callers treat every throw as
// "no AI answer" and fall through to handoff — an AI outage can never break
// the widget, it just makes it humbler.

// Top-K retrieval over the generated tsvector, two passes. plainto_tsquery
// ANDs every term, which is precise but brittle against chatty phrasing
// ("if I change my mind do I get anything back") — so when the strict pass
// finds nothing, retry with the same words OR'd together and let ts_rank
// sort the loose matches. The AI's grounding check is what keeps a loose
// match from becoming a wrong answer.
export async function searchArticles(db, query, limit = 3) {
  const q = String(query || '').slice(0, 500);
  if (!q.trim()) return [];

  const strict = await db.query(
    `SELECT id, title, body, ts_rank(search, plainto_tsquery('english', $1)) AS rank
       FROM kb_articles
      WHERE published AND search @@ plainto_tsquery('english', $1)
      ORDER BY rank DESC
      LIMIT $2`,
    [q, limit],
  );
  if (strict.rows.length) return strict.rows;

  // OR the words (letters/digits only, deduped, capped) for the recall pass.
  const words = [...new Set(q.toLowerCase().match(/[a-z0-9]{3,}/g) || [])].slice(0, 12);
  if (!words.length) return [];
  const orQuery = words.join(' | ');
  const loose = await db.query(
    `SELECT id, title, body, ts_rank(search, to_tsquery('english', $1)) AS rank
       FROM kb_articles
      WHERE published AND search @@ to_tsquery('english', $1)
      ORDER BY rank DESC
      LIMIT $2`,
    [orQuery, limit],
  );
  return loose.rows;
}

// One JSON-out call: { answer, confident }. `confident: false` means the
// articles didn't cover it — the widget then offers the human path instead
// of presenting a guess as support gospel.
export async function aiAnswer(ai, { widgetName, question, history, articles }) {
  const context = articles
    .map((a, i) => `ARTICLE ${i + 1} — ${a.title}\n${String(a.body).slice(0, 3000)}`)
    .join('\n\n');

  const r = await ai.generateText({
    purpose: 'chat-answer',
    model: 'haiku',
    maxTokens: 800,
    system:
      `You are the instant-answer assistant in the "${widgetName}" chat widget. Answer the visitor's question using ONLY the articles provided. ` +
      `Respond with ONLY a JSON object, no prose, no code fences: {"answer": "...", "confident": true|false}. ` +
      `Rules: plain text answer, 1-3 short paragraphs, no markdown. If the articles genuinely answer it, be specific and confident:true. ` +
      `If they don't cover it, set confident:false and write one sentence saying you'll get a person — never invent product facts.`,
    prompt: `${context || '(no matching articles)'}\n\nRECENT CHAT:\n${history}\n\nVISITOR QUESTION: ${question}`,
  });
  if (r.finishReason === 'length') throw new Error('answer truncated');
  const parsed = JSON.parse(String(r.text || '').replace(/^```(?:json)?\s*|\s*```$/g, ''));
  const answer = String(parsed.answer || '').trim().slice(0, 4000);
  if (!answer) throw new Error('empty answer');
  return { answer, confident: parsed.confident === true };
}
