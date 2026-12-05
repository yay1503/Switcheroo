export function extractJSON<T = unknown>(rawText: string): T {
  const trimmed = rawText.trim();

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // continue to next layer
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim()) as T;
    } catch {
      // continue to next layer
    }
  }

  const firstObject = trimmed.indexOf("{");
  const firstArray = trimmed.indexOf("[");

  let start = -1;
  if (firstObject !== -1 && firstArray !== -1) {
    start = Math.min(firstObject, firstArray);
  } else {
    start = Math.max(firstObject, firstArray);
  }

  const end = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"));

  if (start !== -1 && end > start) {
    const candidate = trimmed.slice(start, end + 1);
    try {
      return JSON.parse(candidate) as T;
    } catch {

    }
  }

  throw new Error("Failed to extract valid JSON from model response.");
}