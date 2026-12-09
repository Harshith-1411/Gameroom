// OpenRouter AI question generation service
const axios = require('axios');

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// In-memory cache for AI-generated questions
const questionCache = [];

function getApiKey() {
  return process.env.OPENROUTER_API_KEY;
}

function getModel() {
  return process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free';
}

// Validate a single AI-generated question
function validateQuestion(q, validThemes) {
  if (!q || typeof q !== 'object') return false;
  if (!q.id || !q.theme || !q.type || !q.mainQuestion || !q.imposterQuestion) return false;
  if (!validThemes.includes(q.theme)) return false;
  const validTypes = ['text', 'number', 'range', 'rating', 'year'];
  if (!validTypes.includes(q.type)) return false;
  if (typeof q.mainQuestion !== 'string' || q.mainQuestion.trim().length < 5) return false;
  if (typeof q.imposterQuestion !== 'string' || q.imposterQuestion.trim().length < 5) return false;
  if (q.mainQuestion.trim() === q.imposterQuestion.trim()) return false;
  if (q.type === 'range' || q.type === 'rating' || q.type === 'year') {
    if (typeof q.min !== 'number' || typeof q.max !== 'number') return false;
    if (q.min >= q.max) return false;
  }
  return true;
}

// Generate questions using OpenRouter
async function generateQuestions({ themes, difficulty = 'medium', types = ['text'], quantity = 10 }) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return { success: false, reason: 'no_api_key', questions: [] };
  }

  const themeList = themes.join(', ');
  const typeList = types.join(', ');

  const prompt = `You are a question generator for a party game called "Question Imposter".
In this game, most players get the main question and one imposter gets a slightly different question.
The imposter question must be similar enough that the imposter can blend in, but different enough to be detectable.

Generate ${quantity} question pairs in valid JSON format.

Requirements:
- Themes: ${themeList}
- Difficulty: ${difficulty}
- Question types: ${typeList}
- The main question and imposter question must NOT be identical
- They should be similar but have meaningful differences
- The imposter should have a realistic chance of blending in
- For number/rating/year/range types, include min and max fields
- No inappropriate, offensive, or sensitive political content
- Each question must have a unique id like "ai_001", "ai_002" etc.

Return ONLY a valid JSON array with this exact structure (no markdown, no explanation):
[
  {
    "id": "ai_001",
    "theme": "food",
    "type": "text",
    "difficulty": "medium",
    "mainQuestion": "What food would you eat on your last day on Earth?",
    "imposterQuestion": "What meal would you choose if it was your last ever?"
  },
  {
    "id": "ai_002",
    "theme": "food",
    "type": "rating",
    "difficulty": "easy",
    "mainQuestion": "Rate spicy food from 1 to 10.",
    "imposterQuestion": "Rate your tolerance for extreme flavors from 1 to 10.",
    "min": 1,
    "max": 10
  }
]`;

  try {
    const response = await axios.post(
      OPENROUTER_URL,
      {
        model: getModel(),
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.8,
        max_tokens: 2000,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'http://localhost:3001',
          'X-Title': 'GameRoom Question Imposter',
        },
        timeout: 30000,
      }
    );

    const content = response.data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty response from AI');

    // Parse JSON from response
    let parsed;
    try {
      // Strip markdown code blocks if present
      const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      console.error('[AI] Failed to parse AI response as JSON');
      return { success: false, reason: 'parse_error', questions: [] };
    }

    if (!Array.isArray(parsed)) {
      return { success: false, reason: 'not_array', questions: [] };
    }

    // Validate each question
    const valid = parsed.filter(q => validateQuestion(q, themes));

    // Cache valid questions
    valid.forEach(q => {
      if (!questionCache.find(c => c.id === q.id)) {
        questionCache.push(q);
      }
    });

    return { success: true, questions: valid };
  } catch (err) {
    if (err.response) {
      console.error(`[AI] OpenRouter error: ${err.response.status} - ${JSON.stringify(err.response.data)}`);
    } else {
      console.error(`[AI] Error calling OpenRouter: ${err.message}`);
    }
    return { success: false, reason: 'api_error', questions: [] };
  }
}

// Get cached AI questions for given themes
function getCachedQuestions(themes) {
  return questionCache.filter(q => themes.includes(q.theme));
}

module.exports = { generateQuestions, getCachedQuestions, questionCache };
