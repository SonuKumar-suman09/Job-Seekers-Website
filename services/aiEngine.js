// ====== MODULAR AI CAREER INTELLIGENCE ENGINE ======
// Explainable, deterministic scoring & extraction (never fabricates candidate skills)

const KNOWN_TECH_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Next.js', 'Node.js', 'Express', 'Python',
  'FastAPI', 'Django', 'Java', 'Spring Boot', 'Go', 'SQL', 'PostgreSQL', 'MongoDB',
  'Redis', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'Machine Learning',
  'Deep Learning', 'NLP', 'LLMs', 'RAG', 'Power BI', 'Tableau', 'Excel', 'Git',
  'REST APIs', 'GraphQL', 'CI/CD', 'Tailwind CSS', 'HTML', 'CSS', 'C++'
];

function normalizeList(arr) {
  return (Array.isArray(arr) ? arr : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);
}

function computeExplainableJobMatch(profile, job) {
  const candidateSkills = normalizeList(profile?.skills);
  const candidateLower = new Set(candidateSkills.map((s) => s.toLowerCase()));

  const jobText = `${job.title || ''} ${job.description || ''} ${job.fullDescription || ''} ${(job.tags || []).join(' ')}`.toLowerCase();
  const jobRequired = normalizeList(job.tags).length
    ? normalizeList(job.tags)
    : KNOWN_TECH_SKILLS.filter((k) => jobText.includes(k.toLowerCase()));

  const matchedSkills = jobRequired.filter((s) => candidateLower.has(s.toLowerCase()));
  const missingSkills = jobRequired.filter((s) => !candidateLower.has(s.toLowerCase()));

  const skillsScore = jobRequired.length > 0
    ? Math.round((matchedSkills.length / jobRequired.length) * 100)
    : (candidateSkills.length > 0 ? 70 : 40);

  // Education match
  const candEdu = String(profile?.education?.degree || profile?.education?.highestQualification || '').toLowerCase();
  const jobEdu = String(job.education || 'Any Qualification').toLowerCase();
  let educationScore = 100;
  if (jobEdu && !jobEdu.includes('any')) {
    educationScore = candEdu && (jobEdu.includes(candEdu) || candEdu.includes('b.tech') || candEdu.includes('b.e') || candEdu.includes('mca'))
      ? 100
      : (candEdu ? 65 : 50);
  }

  // Experience match
  const candExp = String(profile?.experience?.level || 'Fresher').toLowerCase();
  const jobExp = String(job.experienceLevel || '').toLowerCase();
  let experienceScore = 85;
  if (jobExp.includes('fresher') || jobExp.includes('intern')) {
    experienceScore = (candExp.includes('fresher') || candExp.includes('intern') || candExp.includes('0')) ? 100 : 80;
  } else if (jobExp && candExp && jobExp.includes(candExp)) {
    experienceScore = 100;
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

  return {
    overallScore,
    model: 'weighted-v1 (50% skills, 20% experience, 15% education, 15% location)',
    breakdown: {
      technicalSkills: skillsScore,
      experience: experienceScore,
      education: educationScore,
      locationAndMode: locationScore
    },
    matchedSkills,
    missingSkills,
    explanation: matchedSkills.length
      ? `Matched ${matchedSkills.length} of ${jobRequired.length || matchedSkills.length} key skills (${matchedSkills.join(', ')}).`
      : 'Add relevant skills to your profile to improve compatibility scoring.'
  };
}

function extractResumeSuggestions(textContent) {
  const text = String(textContent || '');
  const lower = text.toLowerCase();
  const detectedSkills = KNOWN_TECH_SKILLS.filter((s) => lower.includes(s.toLowerCase()));
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+91[\s-]?)?[6-9]\d{9}/);
  const gradYearMatch = text.match(/\b(202[0-9]|2030)\b/);

  return {
    requiresUserConfirmation: true,
    detectedSkills,
    detectedEmail: emailMatch ? emailMatch[0] : null,
    detectedPhone: phoneMatch ? phoneMatch[0] : null,
    detectedGraduationYear: gradYearMatch ? gradYearMatch[0] : null
  };
}

function generateInterviewPrep({ jobTitle, skills = [] }) {
  const role = String(jobTitle || 'Software Engineer').trim();
  const topSkills = normalizeList(skills).slice(0, 4);
  const questions = [
    { category: 'Role & Architecture', question: `Walk me through a production project you built relevant to ${role}. What trade-offs did you make?` },
    { category: 'Problem Solving', question: `How do you debug latency or state-consistency issues in a ${role} workflow?` },
    ...topSkills.map((s) => ({
      category: `Technical (${s})`,
      question: `Explain core concepts, performance pitfalls, and best practices you follow when using ${s}.`
    })),
    { category: 'Behavioral', question: 'Describe a time you handled an ambiguous requirement or tight deadline.' }
  ];
  return { role, questions };
}

function buildCareerCopilotSuggestions(profile, targetJobs = []) {
  const candSkills = new Set(normalizeList(profile?.skills).map((s) => s.toLowerCase()));
  const freq = new Map();
  for (const j of targetJobs.slice(0, 40)) {
    for (const t of normalizeList(j.tags)) {
      const k = t.trim();
      if (!candSkills.has(k.toLowerCase())) {
        freq.set(k, (freq.get(k) || 0) + 1);
      }
    }
  }
  const topMissingSkills = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([skill, demandCount]) => ({ skill, demandCount }));

  return {
    currentSkillsCount: candSkills.size,
    recommendedSkillsToLearn: topMissingSkills,
    guidance: topMissingSkills.length
      ? `Based on ${targetJobs.length} live roles, learning ${topMissingSkills.slice(0, 3).map((x) => x.skill).join(', ')} will unlock the highest number of matches.`
      : 'Your profile skills align well with current openings. Keep your resume updated.'
  };
}

module.exports = {
  computeExplainableJobMatch,
  extractResumeSuggestions,
  generateInterviewPrep,
  buildCareerCopilotSuggestions
};
