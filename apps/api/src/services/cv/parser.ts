import { createRequire } from 'node:module';
import { ParsedCVSchema, type FactInput, type ParsedCV } from '@dakiya/shared';

const KNOWN_SKILLS = [
  'TypeScript',
  'JavaScript',
  'Python',
  'Go',
  'Rust',
  'Java',
  'C++',
  'React',
  'Next.js',
  'Node.js',
  'Express',
  'FastAPI',
  'Django',
  'PostgreSQL',
  'Postgres',
  'Redis',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'GraphQL',
  'Tailwind',
  'Drizzle',
  'Prisma',
  'PyTorch',
  'TensorFlow',
  'LangChain',
  'RAG',
  'LLM',
  'Agents',
  'SQL',
  'MongoDB',
  'Kafka',
  'ClickHouse',
  'Flutter',
  'React Native',
  'Swift',
  'Kotlin',
  'Figma',
];

const INDIAN_CITIES = [
  'Bengaluru',
  'Bangalore',
  'Mumbai',
  'Delhi',
  'New Delhi',
  'Gurugram',
  'Gurgaon',
  'Noida',
  'Hyderabad',
  'Chennai',
  'Pune',
  'Kolkata',
  'Ahmedabad',
  'Jaipur',
  'Kochi',
  'Indore',
  'Chandigarh',
  'Kurnool',
  'Pilani',
  'Kharagpur',
  'Kanpur',
  'Roorkee',
  'Guwahati',
  'Vellore',
  'Warangal',
  'Trichy',
  'Surathkal',
];

const COLLEGE_REGEX =
  /\b((?:IIIT-DM|IIITDM|IIT|IIIT|NIT|BITS|VIT|SRM|DTU|NSUT|IISc|IIM|ISI|Manipal|DAIICT|COEP|VJTI|Jadavpur|Anna University|RVCE|PES|BMSCE|MSRIT|Ashoka|Plaksha|Thapar)[A-Za-z0-9\s,&-]{0,42}?)(?=\s*(?:\||—|–|,?\s*(?:B\.?Tech|B\.?E\.?|M\.?Tech|M\.?S\.?|Dual|Computer|CSE|ECE|20\d{2}|CGPA|GPA)|\r|\n|$))/i;

export function detectMagicFormat(buffer: Buffer): 'pdf' | 'zip' | 'text' | 'binary' {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'pdf';
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    return 'zip';
  }
  // Reject binary payloads containing NUL bytes
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  if (sample.includes(0x00)) {
    return 'binary';
  }
  return 'text';
}

export async function extractTextFromFile(
  buffer: Buffer,
  filename: string,
  mimetype?: string
): Promise<string> {
  const lower = filename.toLowerCase();
  const magic = detectMagicFormat(buffer);

  if (lower.endsWith('.pdf') || mimetype === 'application/pdf') {
    if (magic !== 'pdf') {
      throw new Error(
        'Invalid PDF file: magic bytes do not match %PDF-. Please upload a genuine PDF file.'
      );
    }
    const require = createRequire(import.meta.url);
    const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
      buf: Buffer | Uint8Array
    ) => Promise<{ text: string }>;
    // Copy into an unpooled Uint8Array so pdf.js reads at byteOffset 0 instead of a shared Buffer slab.
    const data = await pdfParse(Uint8Array.from(buffer));
    const text = (data.text ?? '').trim();
    if (text.length < 25) {
      throw new Error(
        'Could not extract readable text from this PDF (it may be scanned or image-only). Please upload a text-based PDF, DOCX, or paste your CV text.'
      );
    }
    return text;
  }

  if (
    lower.endsWith('.docx') ||
    mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    if (magic !== 'zip') {
      throw new Error(
        'Invalid DOCX file: magic bytes do not match OOXML/ZIP header. Please upload a valid DOCX.'
      );
    }
    const { default: mammoth } = await import('mammoth');
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value ?? '').trim();
    if (text.length < 20) {
      throw new Error('Could not extract readable text from this DOCX file.');
    }
    return text;
  }

  if (lower.endsWith('.txt') || lower.endsWith('.md') || mimetype?.startsWith('text/')) {
    if (magic !== 'text') {
      throw new Error('Invalid text file: binary content detected.');
    }
    const text = buffer.toString('utf8').trim();
    if (text.length < 20) {
      throw new Error('Uploaded text file is too short to parse.');
    }
    return text;
  }

  throw new Error('Unsupported file format. Please upload a PDF, DOCX, or TXT file.');
}

function splitSections(rawText: string): Record<string, string[]> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sections: Record<string, string[]> = { header: [] };
  let current = 'header';

  const headings: Array<[string, RegExp]> = [
    ['education', /^(education|academics|academic background)\b[:\s-]*$/i],
    ['experience', /^(experience|work experience|internships|employment)\b[:\s-]*$/i],
    ['projects', /^(projects|selected projects|key projects|personal projects)\b[:\s-]*$/i],
    ['skills', /^(skills|technical skills|tech stack|tools)\b[:\s-]*$/i],
    ['interests', /^(interests|domains|areas of interest)\b[:\s-]*$/i],
    [
      'other',
      /^(summary|profile|achievements|certifications|publications|awards|coursework|relevant coursework|extracurricular|positions of responsibility|leadership)\b[:\s-]*$/i,
    ],
  ];

  for (const line of lines) {
    const matched = headings.find(([, re]) => re.test(line));
    if (matched) {
      current = matched[0];
      sections[current] ??= [];
      continue;
    }
    sections[current] ??= [];
    sections[current]?.push(line);
  }

  return sections;
}

function extractLinks(rawText: string): Record<string, string> {
  const links: Record<string, string> = {};
  const urls = rawText.match(/https?:\/\/[^\s)>,]+/gi) ?? [];
  for (const rawUrl of urls) {
    const url = rawUrl.replace(/[.,;]+$/, '');
    if (url.includes('github.com') && !links.github) {
      links.github = url;
    } else if (url.includes('linkedin.com') && !links.linkedin) {
      links.linkedin = url;
    } else if ((url.includes('x.com') || url.includes('twitter.com')) && !links.twitter) {
      links.twitter = url;
    } else if (!links.portfolio) {
      links.portfolio = url;
    }
  }
  return links;
}

function extractSkills(rawText: string, skillLines: string[]): string[] {
  const found = new Set<string>();
  const lower = rawText.toLowerCase();

  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])${escaped.toLowerCase()}([^a-z0-9]|$)`, 'i');
    if (re.test(lower)) {
      found.add(skill === 'Postgres' ? 'PostgreSQL' : skill);
    }
  }

  for (const line of skillLines) {
    const cleaned = line.replace(/^[•*-]\s*/, '').replace(/^[A-Za-z\s]+:\s*/, '');
    for (const token of cleaned.split(/[,|•/]+/)) {
      const t = token.trim();
      if (t.length >= 2 && t.length <= 32 && !/^\d+$/.test(t)) {
        found.add(t);
      }
    }
  }

  return Array.from(found).slice(0, 20);
}

const BULLET_VERB_START =
  /^(?:built|created|designed|developed|established|implemented|integrated|optimized|reduced|increased|managed|led|engineered|deployed|configured|automated|architected|collaborated|maintained|tested|migrated|wrote|used)\b/i;

function extractProjects(projectLines: string[]): ParsedCV['projects'] {
  const projects: ParsedCV['projects'] = [];
  for (const line of projectLines) {
    const isBullet = /^[•*-]\s*/.test(line);
    const clean = line.replace(/^[•*-]\s*/, '').trim();
    if (!clean) continue;
    const urlMatch = clean.match(/https?:\/\/[^\s)>,]+/i);
    const url = urlMatch ? urlMatch[0].replace(/[.,;]+$/, '') : null;

    if (isBullet && BULLET_VERB_START.test(clean)) {
      if (projects.length > 0) {
        const last = projects[projects.length - 1]!;
        last.description = last.description ? `${last.description} ${clean}` : clean;
        if (url && !last.url) last.url = url;
      }
      continue;
    }

    // Heuristic: "ProjectName — description" or "ProjectName: description"
    const sepMatch = clean.match(/^([A-Za-z0-9][A-Za-z0-9._\-\s]{1,40}?)(?:\s+[—–-]\s+|:\s+)(.+)$/);
    if (sepMatch && sepMatch[1] && !BULLET_VERB_START.test(sepMatch[1].trim())) {
      const name = sepMatch[1].trim();
      const desc = sepMatch[2]?.trim() ?? null;
      const tech = KNOWN_SKILLS.filter((s) =>
        clean.toLowerCase().includes(s.toLowerCase())
      ).slice(0, 6);
      projects.push({ name, description: desc, url, tech });
    } else if (projects.length > 0 && isBullet) {
      const last = projects[projects.length - 1];
      if (last) {
        last.description = last.description ? `${last.description} ${clean}` : clean;
        if (url && !last.url) last.url = url;
      }
    } else if (clean.length <= 50 && !BULLET_VERB_START.test(clean) && !/[.!?]$/.test(clean)) {
      projects.push({ name: clean, description: null, url, tech: [] });
    }
  }
  return projects.slice(0, 8);
}

function extractCompanies(experienceLines: string[]): string[] {
  const companies = new Set<string>();
  for (const line of experienceLines) {
    const clean = line.replace(/^[•*-]\s*/, '').trim();
    if (!clean || clean.length > 90) continue;
    // Match "Role at Company" or "Company — Role" or "Company | Role"
    const atMatch = clean.match(/\bat\s+([A-Z][A-Za-z0-9.&'\s-]{1,35})/);
    if (atMatch?.[1]) {
      companies.add(atMatch[1].split(/[|,–—(]/)[0]?.trim() ?? '');
      continue;
    }
    const sepMatch = clean.match(/^([A-Z][A-Za-z0-9.&'\s-]{1,35})\s*(?:[|–—-])\s*/);
    if (sepMatch?.[1]) {
      companies.add(sepMatch[1].trim());
    }
  }
  return Array.from(companies).filter(Boolean).slice(0, 8);
}

export function parseCVTextDeterministic(rawText: string): ParsedCV {
  const sections = splitSections(rawText);
  const links = extractLinks(rawText);

  const eduBlock = [...(sections.education ?? []), ...(sections.header ?? [])].join('\n');
  const collegeMatch = eduBlock.match(COLLEGE_REGEX) ?? rawText.match(COLLEGE_REGEX);
  const college = collegeMatch?.[1]?.trim().replace(/[,.|]+$/, '') ?? null;

  const yearMatches = eduBlock.match(/\b(20[12][0-9]|203[0-5])\b/g) ?? [];
  const graduation_year =
    yearMatches.length > 0 ? Math.max(...yearMatches.map((y) => Number(y))) : null;

  const headerAndEdu = [...(sections.header ?? []), ...(sections.education ?? [])].join(' ');
  const foundCity = INDIAN_CITIES.find((c) =>
    new RegExp(`\\b${c}\\b`, 'i').test(headerAndEdu)
  );

  const skills = extractSkills(rawText, sections.skills ?? []);
  const projects = extractProjects(sections.projects ?? []);
  const experience = extractCompanies(sections.experience ?? []);
  const interests = (sections.interests ?? [])
    .flatMap((l) => l.replace(/^[•*-]\s*/, '').split(/[,|•]+/))
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 45)
    .slice(0, 10);

  return ParsedCVSchema.parse({
    education: (sections.education ?? []).slice(0, 6),
    experience,
    projects,
    skills,
    interests,
    hometown: foundCity ?? null,
    college,
    graduation_year,
    links,
  });
}

export async function parseCVText(
  rawText: string,
  options?: { ollamaUrl?: string; ollamaModel?: string }
): Promise<ParsedCV> {
  const deterministic = parseCVTextDeterministic(rawText);
  if (!options?.ollamaUrl) {
    return deterministic;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(`${options.ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: options.ollamaModel ?? 'qwen2.5:7b-instruct',
        format: 'json',
        stream: false,
        prompt: [
          'Extract facts from this CV text into strict JSON matching:',
          '{ "education": string[], "experience": string[], "projects": [{"name": string, "description": string|null, "url": string|null, "tech": string[]}], "skills": string[], "interests": string[], "hometown": string|null, "college": string|null, "graduation_year": number|null, "links": Record<string,string> }',
          'Never invent anything not explicitly present in the CV. Use null if unknown.',
          '',
          rawText.slice(0, 6000),
        ].join('\n'),
      }),
    });
    clearTimeout(timeout);

    if (!response.ok) return deterministic;
    const data = (await response.json()) as { response?: string };
    if (!data.response) return deterministic;

    const llmParsed = ParsedCVSchema.parse(JSON.parse(data.response));
    return {
      education: llmParsed.education.length ? llmParsed.education : deterministic.education,
      experience: llmParsed.experience.length ? llmParsed.experience : deterministic.experience,
      projects: llmParsed.projects.length ? llmParsed.projects : deterministic.projects,
      skills: Array.from(new Set([...deterministic.skills, ...llmParsed.skills])).slice(0, 20),
      interests: Array.from(new Set([...deterministic.interests, ...llmParsed.interests])).slice(0, 12),
      hometown: llmParsed.hometown ?? deterministic.hometown,
      college: llmParsed.college ?? deterministic.college,
      graduation_year: llmParsed.graduation_year ?? deterministic.graduation_year,
      links: { ...deterministic.links, ...llmParsed.links },
    };
  } catch {
    return deterministic;
  }
}

export function parsedCvToFacts(parsed: ParsedCV): FactInput[] {
  const facts: FactInput[] = [];
  const seen = new Set<string>();

  const push = (kind: FactInput['kind'], value: string | null | undefined, weight = 1) => {
    const clean = value?.trim();
    if (!clean) return;
    const key = `${kind}:${clean.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    facts.push({ kind, value: clean, source: 'cv', weight });
  };

  push('college', parsed.college, 1.4);
  push('hometown', parsed.hometown, 1.1);
  for (const company of parsed.experience) {
    push('company', company, 1.3);
  }
  for (const project of parsed.projects) {
    const label = project.url ? `${project.name} (${project.url})` : project.name;
    push('project', label, 1.3);
  }
  for (const skill of parsed.skills) {
    push('skill', skill, 1.0);
  }
  for (const interest of parsed.interests) {
    push('interest', interest, 1.0);
  }

  return facts;
}
