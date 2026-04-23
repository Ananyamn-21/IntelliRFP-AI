const { GoogleGenAI } = require("@google/genai");

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});


function parseAIJson(text) {
  // Strip markdown code fences if present
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const cleanText = fenceMatch ? fenceMatch[1].trim() : text.trim();

  try {
    return JSON.parse(cleanText);
  } catch (err) {
    // Fallback: extract first JSON object from text
    const match = cleanText.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (err2) {
        throw new Error('Found JSON-like substring but failed to parse: ' + err2.message);
      }
    }
    throw new Error('Response is not valid JSON: ' + cleanText.substring(0, 200));
  }
}


/**
 * Converts a natural-language procurement description into a structured RFP JSON.
 */
async function toRFP(text) {
  const prompt = `You are a procurement expert assistant that converts natural-language requirements into structured RFP (Request for Proposal) JSON.

RULES:
1. Return ONLY a single JSON object — no markdown, no explanation, no extra text.
2. If the input does NOT describe a procurement/purchasing need (e.g. random text, greetings, jokes, test input), return exactly:
   {"error": true, "message": "Invalid procurement input. Please describe what you need to purchase."}
3. All fields must exist. Use null for unknown values, never omit fields.
4. Do NOT hallucinate values — only use information provided in the input.
5. "budget" must be a number (e.g. 50000) or null — never a string.
6. "items" must have at least one entry if a purchase is described.

OUTPUT SCHEMA (return this exact shape):
{
  "title": "string — concise title for the RFP",
  "description": "string — full description of requirements",
  "budget": number | null,
  "delivery_timeline": "string | null",
  "items": [
    {
      "name": "string",
      "quantity": number | null,
      "specifications": "string | null"
    }
  ],
  "payment_terms": "string | null",
  "warranty": "string | null"
}

INPUT:
${text}`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
  });

  try {
    return parseAIJson(response.text);
  } catch (err) {
    console.error('Failed to parse toRFP AI response:', err.message);
    console.error('Raw response:', response.text);
    throw new Error('AI returned an unreadable response. Please try again.');
  }
}


/**
 * Parses a vendor email/response body into structured proposal fields.
 */
async function parseVendorResponse(rawText) {
  const prompt = `You are a procurement analyst. Extract structured data from this vendor proposal/email.

Return ONLY a single valid JSON object — no markdown, no explanation.

OUTPUT SCHEMA:
{
  "price": number | null,
  "items": [
    { "name": "string", "quantity": number | null, "price": number | null }
  ],
  "delivery": "string | null",
  "warranty": "string | null",
  "payment_terms": "string | null",
  "notes": "string | null"
}

If a field cannot be determined from the text, use null.
"price" should be the total quoted price (number only, no currency symbols).

VENDOR RESPONSE:
${rawText}`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
  });

  try {
    return parseAIJson(response.text);
  } catch (err) {
    console.error('Failed to parse vendor response AI output:', err.message);
    console.error('Raw response:', response.text);
    // Return a safe fallback so the proposal is still saved
    return { price: null, items: [], delivery: null, warranty: null, payment_terms: null, notes: rawText.substring(0, 500) };
  }
}


/**
 * Compares multiple vendor proposals against an RFP and recommends the best vendor.
 */
async function compareProposals(rfp, proposals) {
  const prompt = `You are a senior procurement analyst. Compare these vendor proposals against the RFP requirements and provide a structured evaluation.

RFP:
${JSON.stringify(rfp, null, 2)}

VENDOR PROPOSALS:
${JSON.stringify(proposals, null, 2)}

EVALUATION CRITERIA (in order of importance):
1. Price competitiveness vs. RFP budget
2. Delivery timeline compliance
3. Warranty terms
4. Payment terms flexibility
5. Overall proposal quality

Return ONLY a single valid JSON object — no markdown, no commentary, no extra fields.

OUTPUT SCHEMA:
{
  "rankings": [
    {
      "vendorId": "string",
      "score": number (0-10, one decimal place),
      "summary": "string — 1-2 sentence evaluation"
    }
  ],
  "recommended": {
    "vendorId": "string",
    "reason": "string — one clear sentence explaining the recommendation"
  },
  "savings": number | null
}

- "savings": positive number if the best vendor is under the RFP budget, else null.
- Rank all vendors. Include every vendorId from the proposals array.
- If no clear winner, set recommended.vendorId to the highest scored vendor.`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
  });

  try {
    return parseAIJson(response.text);
  } catch (err) {
    console.error('Failed to parse compareProposals AI output:', err.message);
    console.error('Raw response:', response.text);
    throw new Error('AI comparison failed. Please try again.');
  }
}


module.exports = { toRFP, parseVendorResponse, compareProposals };
