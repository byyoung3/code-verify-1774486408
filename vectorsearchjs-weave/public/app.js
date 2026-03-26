import { VectorSearch } from 'https://cdn.jsdelivr.net/gh/jasonmayes/VectorSearch.js@main/VectorSearch-min.js';

const DB_NAME = 'vectorsearchjs-faq-v1';
const SEEDED_FLAG = `${DB_NAME}:seeded`;

const statusEl = document.getElementById('status');
const queryEl = document.getElementById('query');
const categoryFilterEl = document.getElementById('categoryFilter');
const thresholdEl = document.getElementById('threshold');
const topKEl = document.getElementById('topK');
const resultsEl = document.getElementById('results');
const searchBtn = document.getElementById('searchBtn');

const EMBEDDING_MODEL_CONFIG = {
  runtime: 'transformersjs',
  url: 'Xenova/all-MiniLM-L6-v2',
  sequenceLength: 512,
  tokenizer: ''
};

const vectorSearch = new VectorSearch(EMBEDDING_MODEL_CONFIG);

let docs = [];
let docsBySearchableText = new Map();

function normalizeText(text) {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function toSearchableText(doc) {
  return normalizeText(
    [
      `title: ${doc.title}`,
      `category: ${doc.category}`,
      `tags: ${doc.tags.join(', ')}`,
      `answer: ${doc.answer}`
    ].join(' | ')
  );
}

function validateDocs(inputDocs) {
  for (const doc of inputDocs) {
    if (!doc.id || !doc.title || !doc.answer || !doc.category) {
      throw new Error(`Missing required fields in document: ${JSON.stringify(doc)}`);
    }
    if (!Array.isArray(doc.tags)) {
      throw new Error(`tags must be an array for document: ${doc.id}`);
    }
  }
}

async function loadDocs() {
  const response = await fetch('./faqs.json');
  docs = await response.json();
  validateDocs(docs);

  docsBySearchableText = new Map(
    docs.map((doc) => {
      const searchableText = toSearchableText(doc);
      return [searchableText, { ...doc, searchableText }];
    })
  );
}

async function seedIndexOnce() {
  const alreadySeeded = localStorage.getItem(SEEDED_FLAG) === 'true';
  if (alreadySeeded) {
    statusEl.textContent = 'Index already exists in IndexedDB. Ready to search.';
    return;
  }

  const searchableTexts = docs.map(toSearchableText);
  await vectorSearch.storeTexts(searchableTexts, DB_NAME, statusEl, 4);
  localStorage.setItem(SEEDED_FLAG, 'true');
  statusEl.textContent = 'Index created. Ready to search.';
}

function renderResults(items) {
  resultsEl.innerHTML = '';

  if (items.length === 0) {
    resultsEl.innerHTML = '<li>No matches passed the current threshold and filters.</li>';
    return;
  }

  for (const item of items) {
    const li = document.createElement('li');
    li.innerHTML = `
      <div><strong>${item.title}</strong></div>
      <div>category: ${item.category}</div>
      <div>score: ${item.score.toFixed(4)}</div>
      <p>${item.answer}</p>
      <div>tags: ${item.tags.join(', ')}</div>
      <div>url: ${item.url}</div>
    `;
    resultsEl.appendChild(li);
  }
}

async function runSearch() {
  const query = queryEl.value.trim();
  const threshold = Number(thresholdEl.value);
  const topK = Number(topKEl.value);
  const category = categoryFilterEl.value;

  if (!query) {
    renderResults([]);
    return;
  }

  statusEl.textContent = 'Embedding query...';
  const { embedding } = await vectorSearch.getEmbedding(normalizeText(query));

  statusEl.textContent = 'Searching...';
  const { results } = await vectorSearch.search(embedding, threshold, DB_NAME, topK);

  const enriched = results
    .map((result) => {
      const doc = docsBySearchableText.get(result.text);
      if (!doc) {
        return null;
      }
      return {
        ...doc,
        score: result.score
      };
    })
    .filter(Boolean)
    .filter((doc) => category === 'all' || doc.category === category);

  renderResults(enriched);
  statusEl.textContent = `Found ${enriched.length} result(s).`;
}

async function init() {
  statusEl.textContent = 'Loading model...';
  await vectorSearch.load(statusEl);

  statusEl.textContent = 'Loading data...';
  await loadDocs();

  statusEl.textContent = 'Building index...';
  await seedIndexOnce();

  searchBtn.addEventListener('click', runSearch);
  queryEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      runSearch();
    }
  });

  statusEl.textContent = 'Ready.';
}

init().catch((error) => {
  console.error(error);
  statusEl.textContent = `Error: ${error.message}`;
});
