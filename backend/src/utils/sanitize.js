import sanitizeHtml from "sanitize-html";

export function cleanText(value) {
  return sanitizeHtml(String(value ?? "").trim(), {
    allowedTags: [],
    allowedAttributes: {}
  });
}
