// ====== MODULAR AI CAREER INTELLIGENCE ENGINE ======
// Combines real LLM integration (Gemini / OpenAI via server env keys) with
// deterministic, database-backed job/skill/resume analytics.

const zlib = require('zlib');

const SKILL_CATEGORIES = {
  'Frontend': ['JavaScript', 'TypeScript', 'React', 'Next.js', 'Tailwind CSS', 'HTML', 'CSS', 'Vue.js', 'Angular', 'Redux'],
  'Backend & APIs': ['Node.js', 'Express', 'Python', 'FastAPI', 'Django', 'Java', 'Spring Boot', 'Go', 'REST APIs', 'GraphQL'],
  'Database & Storage': ['SQL', 'PostgreSQL', 'MongoDB', 'MySQL', 'Redis', 'Elasticsearch'],
  'Cloud & DevOps': ['Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'CI/CD', 'Linux', 'Terraform', 'Git'],
  'Data & AI': ['Machine Learning', 'Deep Learning', 'NLP', 'LLMs', 'RAG', 'Power BI', 'Tableau', 'Excel', 'Pandas', 'PyTorch', 'TensorFlow'],
  'Systems & Core': ['C++', 'System Design', 'Microservices', 'Data Structures', 'Algorithms']
};

const KNOWN_TECH_SKILLS = [...new Set(Object.values(SKILL_CATEGORIES).flat())];

function getSkillCategory(skill) {
  const lower = String(skill || '').trim().toLowerCase();
  for (const [cat, list] of Object.entries(SKILL_CATEGORIES)) {
    if (list.some((s) => s.toLowerCase() === lower)) return cat;
  }
  return 'Other Technical';
}

function normalizeList(arr) {
  return (Array.isArray(arr) ? arr : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);
}

function getAiProviderStatus() {
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    return {
      configured: true,
      provider: 'gemini',
      model: process.env.GEMINI_MODEL || 'gemini-2.0-flash'
    };
  }
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (openaiKey) {
    return {
      configured: true,
      provider: 'openai',
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini'
    };
  }
  return {
    configured: false,
    provider: null,
    model: null
  };
}

function parseJsonFromLlmText(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callConfiguredLlmJson({ systemPrompt, userPrompt }) {
  const status = getAiProviderStatus();
  if (!status.configured) {
    const err = new Error('AI provider API key (GEMINI_API_KEY or OPENAI_API_KEY) is not configured on the server.');
    err.code = 'AI_PROVIDER_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }

  if (status.provider === 'gemini') {
    const apiKey = String(process.env.GEMINI_API_KEY).trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(status.model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.35 }
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error?.message || `Gemini API error (${res.status}).`);
      err.code = 'AI_PROVIDER_ERROR';
      err.status = 502;
      throw err;
    }
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { provider: 'gemini', model: status.model, data: parseJsonFromLlmText(text) };
  }

  const openaiKey = String(process.env.OPENAI_API_KEY).trim();
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(25000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openaiKey}`
    },
    body: JSON.stringify({
      model: status.model,
      response_format: { type: 'json_object' },
      temperature: 0.35,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error?.message || `OpenAI API error (${res.status}).`);
    err.code = 'AI_PROVIDER_ERROR';
    err.status = 502;
    throw err;
  }
  const text = data.choices?.[0]?.message?.content || '';
  return { provider: 'openai', model: status.model, data: parseJsonFromLlmText(text) };
}

async function generateAiInterviewQuestions({
  role = 'Software Engineer',
  experienceLevel = '1–3 Years',
  interviewType = 'Technical',
  difficulty = 'Medium',
  count = 5,
  profile = null
}) {
  const safeCount = Math.min(10, Math.max(1, Number(count) || 5));
  const candSkills = normalizeList(profile?.skills).slice(0, 10);
  const systemPrompt = 'You are an expert technical and behavioral interviewer. Return strictly valid JSON with key "questions" containing an array of objects: { "id": number, "category": string, "difficulty": string, "question": string, "expectedTopics": string[] }.';
  const userPrompt = JSON.stringify({
    targetRole: String(role || 'Software Engineer').trim(),
    experienceLevel: String(experienceLevel || '1–3 Years').trim(),
    interviewType: String(interviewType || 'Technical').trim(),
    difficulty: String(difficulty || 'Medium').trim(),
    questionCount: safeCount,
    candidateSkills: candSkills
  });

  const result = await callConfiguredLlmJson({ systemPrompt, userPrompt });
  const questions = Array.isArray(result.data?.questions) ? result.data.questions.slice(0, safeCount) : [];
  if (!questions.length) {
    const err = new Error('AI provider returned no valid interview questions.');
    err.code = 'AI_PROVIDER_ERROR';
    err.status = 502;
    throw err;
  }
  return {
    provider: result.provider,
    model: result.model,
    role,
    experienceLevel,
    interviewType,
    difficulty,
    questions
  };
}

async function evaluateAiInterviewAnswer({
  role = 'Software Engineer',
  interviewType = 'Technical',
  difficulty = 'Medium',
  question,
  answer,
  profile = null
}) {
  if (!question || !answer) {
    const err = new Error('Both interview question and user answer are required.');
    err.status = 400;
    throw err;
  }
  const systemPrompt = 'You are a strict, constructive senior hiring interviewer. Evaluate the candidate answer fairly without fabricating experience. Return strictly valid JSON: { "score": number (0-100), "verdict": string, "strengths": string[], "improvements": string[], "modelAnswer": string }.';
  const userPrompt = JSON.stringify({
    targetRole: role,
    interviewType,
    difficulty,
    question,
    candidateAnswer: answer,
    candidateSkills: normalizeList(profile?.skills).slice(0, 10)
  });

  const result = await callConfiguredLlmJson({ systemPrompt, userPrompt });
  return {
    provider: result.provider,
    model: result.model,
    evaluation: result.data
  };
}

function extractJobSkills(job) {
  const fromTags = normalizeList(job.tags);
  const jobText = `${job.title || ''} ${job.description || ''} ${job.fullDescription || ''}`.toLowerCase();
  const fromText = KNOWN_TECH_SKILLS.filter((k) => jobText.includes(k.toLowerCase()));
  const seen = new Set();
  const combined = [];
  for (const s of [...fromTags, ...fromText]) {
    const lower = s.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      combined.push(s);
    }
  }
  return combined;
}

function computeExplainableJobMatch(profile, job) {
  const candidateSkills = normalizeList(profile?.skills);
  const candidateLower = new Set(candidateSkills.map((s) => s.toLowerCase()));
  const jobRequired = extractJobSkills(job);

  const matchedSkills = jobRequired.filter((s) => candidateLower.has(s.toLowerCase()));
  const missingSkills = jobRequired.filter((s) => !candidateLower.has(s.toLowerCase()));

  const skillsScore = jobRequired.length > 0
    ? Math.round((matchedSkills.length / jobRequired.length) * 100)
    : (candidateSkills.length > 0 ? 70 : 40);

  // Education match
  const candEdu = String(profile?.education?.degree || profile?.education?.highestQualification || '').toLowerCase();
  const jobEdu = String(job.education || 'Any Qualification').toLowerCase();
  let educationScore = 100;
  let educationStatus = 'Meets general requirement';
  if (jobEdu && !jobEdu.includes('any')) {
    if (candEdu && (jobEdu.includes(candEdu) || candEdu.includes('b.tech') || candEdu.includes('b.e') || candEdu.includes('mca') || candEdu.includes('bachelor') || candEdu.includes('master'))) {
      educationScore = 100;
      educationStatus = `Matches (${profile?.education?.highestQualification || candEdu})`;
    } else if (candEdu) {
      educationScore = 65;
      educationStatus = `Partial match (${profile?.education?.highestQualification || candEdu} vs ${job.education})`;
    } else {
      educationScore = 50;
      educationStatus = `Education not specified in profile (Required: ${job.education})`;
    }
  }

  // Experience match
  const candExp = String(profile?.experience?.level || 'Fresher').toLowerCase();
  const jobExp = String(job.experienceLevel || '').toLowerCase();
  let experienceScore = 85;
  let experienceStatus = `Profile level: ${profile?.experience?.level || 'Fresher'}`;
  if (jobExp.includes('fresher') || jobExp.includes('intern')) {
    experienceScore = (candExp.includes('fresher') || candExp.includes('intern') || candExp.includes('0')) ? 100 : 80;
    experienceStatus = experienceScore === 100 ? 'Aligned with entry-level / fresher role' : 'Over-qualified / experienced for entry role';
  } else if (jobExp && candExp && (jobExp.includes(candExp) || candExp.includes(jobExp))) {
    experienceScore = 100;
    experienceStatus = `Matches required level (${job.experienceLevel})`;
  } else if (jobExp) {
    experienceStatus = `Role asks for ${job.experienceLevel} (profile: ${profile?.experience?.level || 'Not set'})`;
  }

  // Location & work mode match
  const candLoc = String(profile?.location || '').toLowerCase();
  const jobLoc = String(job.location || '').toLowerCase();
  let locationScore = 75;
  if (job.isRemote || jobLoc.includes('remote') || (candLoc && jobLoc.includes(candLoc))) {
    locationScore = 100;
  }

  // Documented weighted model: 50% Skills + 20% Experience + 15% Education + 15% Location/WorkMode
  const overallScore = Math.round(
    skillsScore * 0.50 +
    experienceScore * 0.20 +
    educationScore * 0.15 +
    locationScore * 0.15
  );

  const strengths = [];
  if (matchedSkills.length) strengths.push(`Strong skill overlap: ${matchedSkills.join(', ')}`);
  if (experienceScore >= 85) strengths.push(experienceStatus);
  if (educationScore >= 85) strengths.push(educationStatus);
  if (locationScore === 100) strengths.push(`Location / remote mode compatible (${job.location || 'Remote'})`);

  const missingRequirements = [];
  if (missingSkills.length) missingRequirements.push(`Missing technical skills: ${missingSkills.join(', ')}`);
  if (educationScore < 80) missingRequirements.push(educationStatus);
  if (experienceScore < 80) missingRequirements.push(experienceStatus);

  const recommendedPrepTopics = missingSkills.length
    ? missingSkills.slice(0, 4).map((s) => `${s} fundamentals & production patterns`)
    : matchedSkills.slice(0, 3).map((s) => `Advanced ${s} system design & debugging`);

  return {
    overallScore,
    model: 'weighted-v2 (50% skills, 20% experience, 15% education, 15% location)',
    breakdown: {
      technicalSkills: skillsScore,
      experience: experienceScore,
      education: educationScore,
      locationAndMode: locationScore
    },
    experienceStatus,
    educationStatus,
    matchedSkills,
    missingSkills,
    strengths,
    missingRequirements,
    recommendedPrepTopics,
    explanation: jobRequired.length
      ? `Matched ${matchedSkills.length} of ${jobRequired.length} identified job skills (${matchedSkills.join(', ') || 'none yet'}).`
      : 'This listing did not specify structured tech tags; score reflects experience, education, and location alignment.'
  };
}

function buildCareerCopilotIntelligence(profile, targetJobs = [], { roleFilter = '' } = {}) {
  const roleQ = String(roleFilter || '').trim().toLowerCase();
  const analyzedJobs = roleQ
    ? targetJobs.filter((j) => `${j.title || ''} ${j.category || ''} ${j.description || ''}`.toLowerCase().includes(roleQ))
    : targetJobs;

  const candSkillsList = normalizeList(profile?.skills);
  const candSkills = new Set(candSkillsList.map((s) => s.toLowerCase()));

  const skillMap = new Map(); // lower -> { skill, category, demandCount, jobs: [] }
  for (const j of analyzedJobs) {
    const jobSkills = extractJobSkills(j);
    for (const s of jobSkills) {
      const lower = s.toLowerCase();
      if (!skillMap.has(lower)) {
        skillMap.set(lower, {
          skill: s,
          category: getSkillCategory(s),
          demandCount: 0,
          matchedByUser: candSkills.has(lower),
          sampleJobs: []
        });
      }
      const entry = skillMap.get(lower);
      entry.demandCount += 1;
      if (entry.sampleJobs.length < 6) {
        entry.sampleJobs.push({
          id: j.id,
          title: j.title,
          company: j.company,
          location: j.location || 'India',
          source: j.source || (j.application_type === 'internal' ? 'CareerHub Direct' : 'Verified ATS')
        });
      }
    }
  }

  const totalJobs = analyzedJobs.length;
  const allDemanded = [...skillMap.values()]
    .map((item) => ({
      ...item,
      demandPercent: totalJobs > 0 ? Math.round((item.demandCount / totalJobs) * 100) : 0
    }))
    .sort((a, b) => b.demandCount - a.demandCount);

  const matchedSkills = allDemanded.filter((s) => s.matchedByUser);
  const missingSkills = allDemanded.filter((s) => !s.matchedByUser);
  const recommendedSkillsToLearn = missingSkills.slice(0, 8);

  const skillsByCategory = {};
  for (const item of allDemanded.slice(0, 30)) {
    if (!skillsByCategory[item.category]) skillsByCategory[item.category] = [];
    skillsByCategory[item.category].push(item);
  }

  const topMatchedJobs = analyzedJobs
    .slice(0, 60)
    .map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      location: j.location || 'India',
      workMode: j.workMode || j.jobType || 'Full-time',
      source: j.source || (j.application_type === 'internal' ? 'CareerHub Direct' : 'Verified ATS'),
      match: computeExplainableJobMatch(profile, j)
    }))
    .sort((a, b) => b.match.overallScore - a.match.overallScore)
    .slice(0, 8);

  return {
    totalJobsAnalyzed: totalJobs,
    roleFilter: roleFilter || '',
    currentSkillsCount: candSkills.size,
    profileSkills: candSkillsList,
    mostDemandedSkills: allDemanded.slice(0, 18),
    matchedSkills,
    missingSkills: missingSkills.slice(0, 12),
    recommendedSkillsToLearn,
    skillsByCategory,
    topMatchedJobs,
    guidance: totalJobs === 0
      ? 'No active jobs matched this role filter. Try clearing the role filter to analyze all live openings.'
      : recommendedSkillsToLearn.length
        ? `Analyzed ${totalJobs} active CareerHub roles. Adding ${recommendedSkillsToLearn.slice(0, 3).map((x) => x.skill).join(', ')} unlocks the most additional job matches.`
        : `Analyzed ${totalJobs} active CareerHub roles. Your profile covers the top demanded skills across these listings.`
  };
}

function extractTextFromDocxBuffer(buf) {
  // Minimal ZIP local-file-header scanner using built-in zlib
  let offset = 0;
  while (offset + 30 < buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const compression = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.toString('utf8', offset + 30, offset + 30 + nameLen);
    const dataStart = offset + 30 + nameLen + extraLen;
    const dataEnd = compSize > 0 ? dataStart + compSize : buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
    const slice = buf.subarray(dataStart, dataEnd > dataStart ? dataEnd : buf.length);
    if (name === 'word/document.xml') {
      let xml = '';
      if (compression === 0) xml = slice.toString('utf8');
      else if (compression === 8) xml = zlib.inflateRawSync(slice).toString('utf8');
      return xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    }
    if (compSize === 0) break;
    offset = dataStart + compSize;
  }
  return '';
}

function extractTextFromPdfBuffer(buf) {
  const raw = buf.toString('latin1');
  const chunks = [];

  const collectTextOperators = (str) => {
    const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
    let m;
    while ((m = tjRegex.exec(str)) !== null) {
      chunks.push(m[1].replace(/\\([()\\])/g, '$1'));
    }
    const tjArrRegex = /\[([^\]]+)\]\s*TJ/g;
    while ((m = tjArrRegex.exec(str)) !== null) {
      const inner = m[1];
      const strRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
      let sm;
      const lineParts = [];
      while ((sm = strRe.exec(inner)) !== null) {
        lineParts.push(sm[1].replace(/\\([()\\])/g, '$1'));
      }
      if (lineParts.length) chunks.push(lineParts.join(''));
    }
  };

  collectTextOperators(raw);

  // Inflate compressed PDF streams
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm;
  while ((sm = streamRe.exec(raw)) !== null) {
    const streamBuf = Buffer.from(sm[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(streamBuf).toString('latin1');
      collectTextOperators(inflated);
    } catch {
      // Non-flate or partial stream
    }
  }

  return chunks.join(' ').replace(/\s{2,}/g, ' ').trim();
}

function extractTextFromUploadedResume({ buffer, mimetype = '', originalname = '' }) {
  const ext = String(originalname || '').toLowerCase().split('.').pop();
  if (ext === 'txt' || mimetype.startsWith('text/')) {
    return buffer.toString('utf8').trim();
  }
  if (ext === 'docx' || mimetype.includes('wordprocessingml')) {
    return extractTextFromDocxBuffer(buffer);
  }
  if (ext === 'pdf' || mimetype === 'application/pdf') {
    return extractTextFromPdfBuffer(buffer);
  }
  const err = new Error('Unsupported resume format. Please upload a PDF, DOCX, or TXT file.');
  err.status = 400;
  throw err;
}

function analyzeResume({ text, jobDescription = '' }) {
  const cleanText = String(text || '').trim();
  const lower = cleanText.toLowerCase();
  const wordCount = cleanText ? cleanText.split(/\s+/).length : 0;

  const detectedSkills = KNOWN_TECH_SKILLS.filter((s) => lower.includes(s.toLowerCase()));
  const emailMatch = cleanText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = cleanText.match(/(?:\+?\d{1,3}[\s-]?)?\d{10}/);
  const hasExperienceSection = /\b(experience|employment|work history|internships?)\b/i.test(cleanText);
  const hasEducationSection = /\b(education|university|college|b\.tech|b\.e\.|bachelor|master|mca|bca)\b/i.test(cleanText);
  const hasSkillsSection = /\b(skills|technologies|tech stack|competencies)\b/i.test(cleanText);

  const checks = [
    { label: 'Contact Email Present', passed: Boolean(emailMatch) },
    { label: 'Phone Number Present', passed: Boolean(phoneMatch) },
    { label: 'Experience / Projects Section', passed: hasExperienceSection },
    { label: 'Education Section', passed: hasEducationSection },
    { label: 'Skills Section', passed: hasSkillsSection },
    { label: 'Adequate Word Count (150–1200 words)', passed: wordCount >= 150 && wordCount <= 1200 }
  ];

  const formattingIssues = [];
  if (!emailMatch) formattingIssues.push('Missing email address in contact header.');
  if (!phoneMatch) formattingIssues.push('Missing phone number in contact header.');
  if (!hasExperienceSection) formattingIssues.push('No clear Experience or Work History heading detected.');
  if (!hasEducationSection) formattingIssues.push('No Education section heading detected.');
  if (!hasSkillsSection) formattingIssues.push('No explicit Skills section heading detected.');
  if (wordCount < 150) formattingIssues.push(`Resume text is very brief (${wordCount} words); aim for 250–700 words.`);
  if (wordCount > 1200) formattingIssues.push(`Resume is lengthy (${wordCount} words); consider tightening to 1–2 pages.`);

  const passedChecks = checks.filter((c) => c.passed).length;
  const atsScore = Math.round((passedChecks / checks.length) * 100);

  let jobMatchPercentage = null;
  let matchedJdSkills = [];
  let missingKeywords = [];
  let experienceRelevance = hasExperienceSection
    ? 'Experience section detected; tailor bullet points to highlight measurable outcomes.'
    : 'No experience section found; include internships, projects, or work history.';

  const jdClean = String(jobDescription || '').trim();
  if (jdClean) {
    const jdLower = jdClean.toLowerCase();
    const jdSkills = KNOWN_TECH_SKILLS.filter((s) => jdLower.includes(s.toLowerCase()));
    const detectedLower = new Set(detectedSkills.map((s) => s.toLowerCase()));
    matchedJdSkills = jdSkills.filter((s) => detectedLower.has(s.toLowerCase()));
    missingKeywords = jdSkills.filter((s) => !detectedLower.has(s.toLowerCase()));
    jobMatchPercentage = jdSkills.length > 0
      ? Math.round((matchedJdSkills.length / jdSkills.length) * 100)
      : atsScore;
    experienceRelevance = jdSkills.length
      ? `Matched ${matchedJdSkills.length} of ${jdSkills.length} technical keywords from the target job description.`
      : 'Job description had no structured tech keywords; ATS formatting score applied.';
  }

  return {
    wordCount,
    atsCompatibility: {
      score: atsScore,
      checks
    },
    technicalSkills: detectedSkills,
    matchedJdSkills,
    missingKeywords,
    experienceRelevance,
    formattingIssues,
    jobMatchPercentage,
    detectedEmail: emailMatch ? emailMatch[0] : null,
    detectedPhone: phoneMatch ? phoneMatch[0] : null
  };
}

function extractResumeSuggestions(textContent) {
  const analysis = analyzeResume({ text: textContent });
  return {
    requiresUserConfirmation: true,
    detectedSkills: analysis.technicalSkills,
    detectedEmail: analysis.detectedEmail,
    detectedPhone: analysis.detectedPhone,
    analysis
  };
}

module.exports = {
  KNOWN_TECH_SKILLS,
  getAiProviderStatus,
  computeExplainableJobMatch,
  extractResumeSuggestions,
  extractTextFromUploadedResume,
  analyzeResume,
  generateAiInterviewQuestions,
  evaluateAiInterviewAnswer,
  buildCareerCopilotIntelligence
};
