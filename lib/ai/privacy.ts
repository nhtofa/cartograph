// Source is optional even for public repositories, which can contain accidentally published data.
export function includeSource(): boolean {
  return process.env.CARTOGRAPH_AI_INCLUDE_SOURCE?.trim() === "true";
}

export function protectPrompt(text: string): string {
  return text
    .replace(/-----BEGIN ([A-Z ]*PRIVATE KEY)-----[\s\S]*?(?:-----END \1-----|$)/g, "[private key removed]")
    .replace(/\b(?:github_pat_[\w]+|gh[pousr]_[\w]+|sk-(?:proj-|ant-)?[\w-]{12,}|AKIA[A-Z\d]{16}|AIza[\w-]{30,}|xox[baprs]-[\w-]+|sb_secret_[\w-]+|sk_(?:live|test)_[\w-]+)\b/g, "[credential removed]")
    .replace(/(\b(?:Bearer|Basic)\s+)[A-Za-z\d+/_.=~-]+/gi, "$1[credential removed]")
    .replace(/(\b[\w.-]*(?:pass(?:word|wd)?|secret|token|api[_-]?key|access[_-]?key)[\w.-]*["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}]+)/gi, "$1[credential removed]")
    .replace(/(\b[a-z][\w+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, "$1[credentials removed]@");
}
