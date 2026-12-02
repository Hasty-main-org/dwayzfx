import { COURSES, COURSE_TIERS } from '../data/academyData';
import { CourseItem } from '../types';

export interface MatchedTopic {
  kind: 'course' | 'tier';
  id: string;
  title: string;
  subtitle: string;
  score: number;
  course?: CourseItem;
}

interface CorpusDoc {
  kind: 'course' | 'tier';
  id: string;
  title: string;
  subtitle: string;
  tokens: string[];
  course?: CourseItem;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'what',
  'how',
  'can',
  'you',
  'your',
  'about',
  'from',
  'into',
  'does',
  'will',
  'are',
  'have',
  'more',
  'learn',
  'forex',
  'dwayz',
  'academy',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

const CORPUS_DOCS: CorpusDoc[] = [
  ...COURSES.map((c) => ({
    kind: 'course' as const,
    id: c.id,
    title: `Module ${c.order}: ${c.title}`,
    subtitle: c.level,
    tokens: tokenize(`${c.title} ${c.level} ${c.description} ${c.studyFocus} ${c.topics.join(' ')}`),
    course: c,
  })),
  ...COURSE_TIERS.map((t) => ({
    kind: 'tier' as const,
    id: t.id,
    title: `${t.name} (${t.priceLabel})`,
    subtitle: t.categoryLabel,
    tokens: tokenize(`${t.name} ${t.priceLabel} ${t.categoryLabel} ${t.summary} ${t.includes.join(' ')}`),
  })),
];

const VOCABULARY = Array.from(
  new Set(CORPUS_DOCS.flatMap((doc) => doc.tokens))
);

const VOCAB_INDEX = new Map(VOCABULARY.map((term, index) => [term, index]));

function buildVector(tokens: string[]): number[] {
  const vec = new Array<number>(VOCABULARY.length).fill(0);
  for (const token of tokens) {
    const idx = VOCAB_INDEX.get(token);
    if (idx !== undefined) {
      vec[idx] += 1;
    }
  }
  return vec;
}

const DOC_MATRIX_DATA = CORPUS_DOCS.map((doc) => buildVector(doc.tokens));

/**
 * Computes cosine similarity between a learner query and DWAYZ curriculum modules/tiers
 * using client-side TensorFlow.js tensor operations.
 */
export async function matchCurriculumWithTf(
  query: string,
  topK = 2
): Promise<MatchedTopic[]> {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0 || VOCABULARY.length === 0) {
    return [];
  }

  const tf = await import('@tensorflow/tfjs');
  const queryVec = buildVector(queryTokens);
  const hasAnyMatch = queryVec.some((v) => v > 0);
  if (!hasAnyMatch) {
    return [];
  }

  const scores = tf.tidy(() => {
    const docMatrix = tf.tensor2d(DOC_MATRIX_DATA);
    const qTensor = tf.tensor2d([queryVec]);

    const dotProducts = tf.matMul(docMatrix, qTensor, false, true).squeeze([1]);
    const docNorms = tf.norm(docMatrix, 'euclidean', 1);
    const qNorm = tf.norm(qTensor, 'euclidean');
    const denom = tf.maximum(tf.mul(docNorms, qNorm), tf.scalar(1e-6));

    return tf.div(dotProducts, denom).dataSync();
  });

  const ranked: MatchedTopic[] = CORPUS_DOCS.map((doc, idx) => ({
    kind: doc.kind,
    id: doc.id,
    title: doc.title,
    subtitle: doc.subtitle,
    score: Number(scores[idx] ?? 0),
    course: doc.course,
  }))
    .filter((item) => item.score >= 0.14)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return ranked;
}
