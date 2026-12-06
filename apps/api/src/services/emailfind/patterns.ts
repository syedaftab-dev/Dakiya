export interface EmailPatternCandidate {
  address: string;
  pattern:
    | 'first'
    | 'first.last'
    | 'f.last'
    | 'firstl'
    | 'first_last'
    | 'first.m.last'
    | 'first-last'
    | 'last';
  priorConfidence: number;
}

export function extractDomain(websiteOrDomain: string): string {
  const trimmed = websiteOrDomain.trim().toLowerCase();
  const withoutProtocol = trimmed.replace(/^https?:\/\//, '').replace(/^www\./, '');
  return withoutProtocol.split(/[/?#]/)[0] ?? trimmed;
}

function cleanAlpha(token: string): string {
  return token
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z]/g, '');
}

function cleanAllowHyphen(token: string): string {
  return token
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z-]/g, '')
    .replace(/^-+|-+$/g, '');
}

function isInitialCluster(raw: string): boolean {
  const stripped = raw.replace(/\./g, '').trim();
  // e.g., "R.K.", "S.R.", "M.", "RV", "KA" (1-2 uppercase letters or dotted initials)
  if (/^[A-Z]\.?$/.test(raw.trim())) return true;
  if (/^(?:[A-Z]\.){2,4}$/.test(raw.trim())) return true;
  if (/^[A-Z]{2}$/.test(stripped) && raw.trim() === raw.trim().toUpperCase()) return true;
  return false;
}

/**
 * Generates ranked candidate work-email patterns from a founder name + company domain.
 * Handles middle names, hyphenated surnames, single names, and Indian leading/trailing initials.
 */
export function generateEmailPatterns(
  fullName: string,
  domainInput: string
): EmailPatternCandidate[] {
  const domain = extractDomain(domainInput);
  if (!domain || !domain.includes('.')) return [];

  // Split dotted initials like "R.K." into tokens only after inspecting raw space-separated parts
  const rawTokens = fullName
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean);

  if (rawTokens.length === 0) return [];

  const candidates: EmailPatternCandidate[] = [];
  const seen = new Set<string>();
  const add = (
    local: string,
    pattern: EmailPatternCandidate['pattern'],
    priorConfidence: number
  ) => {
    const cleanLocal = local.replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '');
    if (!cleanLocal || !/^[a-z0-9._-]+$/.test(cleanLocal)) return;
    const address = `${cleanLocal}@${domain}`;
    if (seen.has(address)) return;
    seen.add(address);
    candidates.push({ address, pattern, priorConfidence });
  };

  // Single name (e.g., "Vimal")
  if (rawTokens.length === 1) {
    const single = cleanAlpha(rawTokens[0]!);
    if (single) add(single, 'first', 0.85);
    return candidates;
  }

  // Detect leading or trailing Indian initials
  const nonInitialTokens = rawTokens.filter((t) => !isInitialCluster(t));
  const initialTokens = rawTokens.filter((t) => isInitialCluster(t));

  // Case A: Leading initials + surname/given name (e.g. "R.K. Misra", "A.P.J. Abdul Kalam")
  if (rawTokens.length >= 2 && isInitialCluster(rawTokens[0]!) && nonInitialTokens.length >= 1) {
    const leadCompact = initialTokens.map(cleanAlpha).join('');
    const primaryName = cleanAlpha(nonInitialTokens[0]!);
    const lastNonInit = cleanAlpha(nonInitialTokens[nonInitialTokens.length - 1]!);

    if (nonInitialTokens.length === 1) {
      // e.g. "R.K. Misra" -> misra@, rk.misra@, r.misra@, rkmisra@
      add(primaryName, 'last', 0.42);
      if (leadCompact) {
        add(`${leadCompact}.${primaryName}`, 'first.last', 0.28);
        add(`${leadCompact[0]}.${primaryName}`, 'f.last', 0.14);
        add(`${leadCompact}${primaryName}`, 'firstl', 0.1);
      }
      return candidates;
    }

    // e.g. "A.P.J. Abdul Kalam" -> abdul@, abdul.kalam@, a.kalam@, abdulk@
    add(primaryName, 'first', 0.44);
    add(`${primaryName}.${lastNonInit}`, 'first.last', 0.3);
    add(`${primaryName[0]}.${lastNonInit}`, 'f.last', 0.11);
    add(`${primaryName}${lastNonInit[0]}`, 'firstl', 0.08);
    if (leadCompact) add(`${leadCompact}.${lastNonInit}`, 'first.m.last', 0.04);
    return candidates;
  }

  // Case B: Trailing initials (e.g. "Ramanathan RV", "Rishikesh S.R.", "Arun Prakash M.")
  if (
    rawTokens.length >= 2 &&
    isInitialCluster(rawTokens[rawTokens.length - 1]!) &&
    nonInitialTokens.length >= 1
  ) {
    const first = cleanAlpha(nonInitialTokens[0]!);
    const trailCompact = cleanAlpha(rawTokens[rawTokens.length - 1]!);
    add(first, 'first', 0.52);
    if (nonInitialTokens.length >= 2) {
      const second = cleanAlpha(nonInitialTokens[1]!);
      add(`${first}.${second}`, 'first.last', 0.25);
      add(`${first[0]}.${second}`, 'f.last', 0.09);
      add(`${first}${second[0]}`, 'firstl', 0.06);
    }
    if (trailCompact) {
      add(`${first}.${trailCompact}`, 'first.last', 0.05);
      add(`${first}${trailCompact}`, 'firstl', 0.03);
    }
    return candidates;
  }

  // Standard 2+ word name (handles middle names and hyphenated names)
  const firstRaw = rawTokens[0]!;
  const lastRaw = rawTokens[rawTokens.length - 1]!;
  const first = cleanAlpha(firstRaw);
  const lastAlpha = cleanAlpha(lastRaw);
  const lastHyphen = cleanAllowHyphen(lastRaw);
  const middleParts = rawTokens.slice(1, -1).map(cleanAlpha).filter(Boolean);

  if (!first) return candidates;

  add(first, 'first', 0.48);

  if (lastAlpha && lastAlpha !== first) {
    add(`${first}.${lastAlpha}`, 'first.last', 0.3);
    add(`${first[0]}.${lastAlpha}`, 'f.last', 0.09);
    add(`${first}${lastAlpha[0]}`, 'firstl', 0.05);
    add(`${first}_${lastAlpha}`, 'first_last', 0.03);

    if (lastHyphen && lastHyphen.includes('-') && lastHyphen !== lastAlpha) {
      add(`${first}.${lastHyphen}`, 'first-last', 0.02);
    }
    if (middleParts.length > 0 && middleParts[0]) {
      add(`${first}.${middleParts[0][0]}.${lastAlpha}`, 'first.m.last', 0.02);
    }
    add(lastAlpha, 'last', 0.01);
  }

  return candidates;
}
