// Google Gemini (kostenloser Zugang mit eigenem Schlüssel aus Google AI Studio).
// Der Schlüssel liegt nur auf dem Handy. Hinweis: Im kostenlosen Zugang darf Google Eingaben zum Verbessern nutzen.

const MODELS = ['gemini-flash-latest', 'gemini-2.5-flash'];

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

async function ask(key: string, parts: Part[], json = false): Promise<string> {
  let last = '';
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: json ? { responseMimeType: 'application/json', temperature: 0.2 } : { temperature: 0.3 } }),
    });
    if (res.status === 404) { last = 'Modell nicht gefunden'; continue; }
    if (res.status === 400 || res.status === 403) throw new Error('Der Gemini-Schlüssel wird nicht akzeptiert. Bitte im Profil prüfen.');
    if (res.status === 429) throw new Error('Das kostenlose Tageslimit von Gemini ist erreicht. Morgen geht es wieder.');
    if (!res.ok) { last = `Fehler ${res.status}`; continue; }
    const j = await res.json();
    const t = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    if (t) return t;
    last = 'Keine Antwort';
  }
  throw new Error(`Gemini hat nicht geantwortet (${last}).`);
}

/** Gesprochenes Tagebuch kurz zusammenfassen */
export async function summarize(key: string, text: string) {
  return (await ask(key, [{
    text: 'Fasse diesen gesprochenen Tagebucheintrag einer Sportlerin in 1 bis 3 kurzen deutschen Sätzen zusammen. Nenne nur, was für Training, Erholung, Schlaf, Ernährung und Befinden wichtig ist. Keine Ratschläge, keine Einleitung.\n\nEintrag:\n' + text,
  }])).trim();
}

export type FoodGuess = { name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; fiber: number };

/** Essen auf einem Foto schätzen */
export async function foodFromPhoto(key: string, base64: string, mime: string, hint = ''): Promise<FoodGuess[]> {
  const t = await ask(key, [
    { inline_data: { mime_type: mime, data: base64 } },
    {
      text:
        'Schätze für jedes Lebensmittel auf dem Foto die Menge und die Nährwerte. Antworte nur mit JSON: ' +
        '[{"name": "deutscher Name", "grams": Zahl, "kcal": Zahl, "protein": Gramm, "carbs": Gramm, "fat": Gramm, "fiber": Gramm}]. ' +
        (hint ? `Hinweis der Person: ${hint}` : ''),
    },
  ], true);
  const arr = JSON.parse(t.replace(/^```json|```$/g, ''));
  return (Array.isArray(arr) ? arr : [arr]).map((x: Partial<FoodGuess>) => ({
    name: String(x.name ?? 'Essen'), grams: Math.round(Number(x.grams) || 0), kcal: Math.round(Number(x.kcal) || 0),
    protein: Math.round(Number(x.protein) || 0), carbs: Math.round(Number(x.carbs) || 0), fat: Math.round(Number(x.fat) || 0), fiber: Math.round(Number(x.fiber) || 0),
  }));
}

/** Prüft den Schlüssel mit einer winzigen Anfrage */
export async function testKey(key: string) {
  await ask(key, [{ text: 'Antworte nur mit OK.' }]);
}

/** Gesprochenes Essen („200 g Haferflocken und eine Banane“) in Lebensmittel mit Nährwerten zerlegen */
export async function foodFromText(key: string, text: string): Promise<FoodGuess[]> {
  const t = await ask(key, [{
    text:
      'Zerlege diese Beschreibung einer Mahlzeit in Lebensmittel. Schätze Menge (Gramm) und Nährwerte mit üblichen deutschen Nährwerttabellen. ' +
      'Antworte nur mit JSON: [{"name": "deutscher Name", "grams": Zahl, "kcal": Zahl, "protein": Gramm, "carbs": Gramm, "fat": Gramm, "fiber": Gramm}].\n\n' + text,
  }], true);
  const arr = JSON.parse(t.replace(/^```json|```$/g, ''));
  return (Array.isArray(arr) ? arr : [arr]).map((x: Partial<FoodGuess>) => ({
    name: String(x.name ?? 'Essen'), grams: Math.round(Number(x.grams) || 0), kcal: Math.round(Number(x.kcal) || 0),
    protein: Math.round(Number(x.protein) || 0), carbs: Math.round(Number(x.carbs) || 0), fat: Math.round(Number(x.fat) || 0), fiber: Math.round(Number(x.fiber) || 0),
  }));
}
