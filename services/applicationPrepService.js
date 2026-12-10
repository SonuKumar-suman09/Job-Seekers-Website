// ====== INTELLIGENT APPLICATION REQUIREMENTS & PROFILE AUTOFILL ENGINE ======
const platformDb = require('./platformDb');

function isNonEmpty(val) {
  if (Array.isArray(val)) return val.length > 0;
  return String(val ?? '').trim().length > 0;
}

function computeProfileCompletion(profile, user, resumes) {
  const checks = [
    isNonEmpty(profile?.fullName || user?.name),
    isNonEmpty(profile?.email || user?.email),
    isNonEmpty(profile?.phone || user?.phone),
    isNonEmpty(profile?.location),
    isNonEmpty(profile?.education?.highestQualification),
    isNonEmpty(profile?.education?.graduationYear),
    isNonEmpty(profile?.skills),
    isNonEmpty(profile?.experience?.level),
    isNonEmpty(profile?.linkedin || profile?.github || profile?.portfolio),
    Array.isArray(resumes) && resumes.length > 0
  ];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

function buildJobRequirements(job) {
  const workMode = String(job?.workMode || job?.work_mode || '').toLowerCase();
  const isOnsiteOrHybrid = workMode.includes('onsite') || workMode.includes('hybrid') || workMode.includes('office');
  const expLevel = String(job?.experienceLevel || job?.experience_level || '').toLowerCase();
  const needsGradYear = expLevel.includes('fresher') || expLevel.includes('intern') || expLevel.includes('0') || Boolean(job?.allow_freshers);

  const mandatoryFields = [
    { key: 'fullName', label: 'Full Name', step: 1, type: 'text' },
    { key: 'email', label: 'Email Address', step: 1, type: 'email' },
    { key: 'phone', label: 'Phone Number', step: 1, type: 'tel' }
  ];
  if (isOnsiteOrHybrid) {
    mandatoryFields.push({ key: 'location', label: 'Current Location / Address', step: 1, type: 'text' });
  }
  if (needsGradYear) {
    mandatoryFields.push({ key: 'graduationYear', label: 'Graduation Year', step: 2, type: 'text' });
  }
  if (job?.cover_letter_required) {
    mandatoryFields.push({ key: 'coverLetter', label: 'Cover Letter', step: 4, type: 'textarea' });
  }
  if (job?.portfolio_required) {
    mandatoryFields.push({ key: 'portfolio', label: 'Portfolio URL', step: 1, type: 'url' });
  }

  const requiredDocuments = [];
  if (job?.resume_required !== false) {
    requiredDocuments.push({ key: 'resumeId', label: 'Resume (PDF or DOCX)', step: 4, type: 'file' });
  }

  const optionalFields = [
    { key: 'linkedin', label: 'LinkedIn URL' },
    { key: 'github', label: 'GitHub URL' },
    { key: 'portfolio', label: 'Portfolio URL' },
    { key: 'projects', label: 'Projects & Certificates' },
    { key: 'coverLetter', label: 'Cover Letter' }
  ];

  const screeningQuestions = Array.isArray(job?.screening_questions)
    ? job.screening_questions
    : (Array.isArray(job?.questions) ? job.questions : []);

  return {
    mandatoryFields,
    optionalFields,
    requiredDocuments,
    screeningQuestions
  };
}

function prepareApplication({ user, job, existingApplications = [] }) {
  const profile = platformDb.getProfile(user.id) || {};
  const resumes = platformDb.listResumesForUser(user.id) || [];
  const defaultResume = resumes.find((r) => r.is_default) || resumes[0] || null;

  const prefilled = {
    personal: {
      fullName: profile.fullName || user.name || '',
      email: profile.email || user.email || '',
      phone: profile.phone || user.phone || '',
      location: profile.location || '',
      linkedin: profile.linkedin || '',
      github: profile.github || '',
      portfolio: profile.portfolio || ''
    },
    education: {
      highestQualification: profile.education?.highestQualification || '',
      university: profile.education?.university || '',
      degree: profile.education?.degree || '',
      specialization: profile.education?.specialization || '',
      graduationYear: profile.education?.graduationYear || '',
      cgpa: profile.education?.cgpa || ''
    },
    experience: {
      level: profile.experience?.level || 'Fresher',
      employmentStatus: profile.experience?.employmentStatus || 'Actively Looking',
      expectedSalary: profile.experience?.expectedSalary || '',
      noticePeriod: profile.experience?.noticePeriod || 'Immediate',
      projects: profile.experience?.projects || '',
      workHistory: profile.experience?.workHistory || ''
    },
    skills: Array.isArray(profile.skills) ? profile.skills : [],
    defaultCoverLetter: profile.defaultCoverLetter || '',
    resumes: resumes.map((r) => ({
      id: r.id,
      file_name: r.file_name,
      file_type: r.file_type,
      file_size: r.file_size,
      is_default: Boolean(r.is_default),
      created_at: r.created_at
    })),
    defaultResumeId: defaultResume ? defaultResume.id : null
  };

  const requirements = buildJobRequirements(job);
  const valueByKey = {
    fullName: prefilled.personal.fullName,
    email: prefilled.personal.email,
    phone: prefilled.personal.phone,
    location: prefilled.personal.location,
    graduationYear: prefilled.education.graduationYear,
    coverLetter: prefilled.defaultCoverLetter,
    portfolio: prefilled.personal.portfolio,
    linkedin: prefilled.personal.linkedin,
    github: prefilled.personal.github,
    projects: prefilled.experience.projects,
    resumeId: prefilled.defaultResumeId
  };

  const missingMandatory = [];
  for (const reqField of requirements.mandatoryFields) {
    if (!isNonEmpty(valueByKey[reqField.key])) {
      missingMandatory.push({
        ...reqField,
        reason: `Required for ${job?.title || 'this role'} and missing from your saved profile.`
      });
    }
  }
  for (const docReq of requirements.requiredDocuments) {
    if (!isNonEmpty(valueByKey[docReq.key])) {
      missingMandatory.push({
        ...docReq,
        reason: 'Please upload or select a PDF/DOCX resume.'
      });
    }
  }

  const missingOptional = requirements.optionalFields.filter((f) => !isNonEmpty(valueByKey[f.key]));
  const profileCompletionPercent = computeProfileCompletion(profile, user, resumes);

  const activeExisting = existingApplications.find(
    (a) => String(a.job_id) === String(job?.id) && !['Draft', 'Withdrawn'].includes(a.status)
  ) || null;

  const isExpired = (job?.expiresAt && !Number.isNaN(Date.parse(job.expiresAt)) && Date.parse(job.expiresAt) <= Date.now()) ||
    (job?.status && !['Published', 'active', 'published'].includes(job.status));

  let readiness;
  if (isExpired) {
    readiness = {
      readyForOneClick: false,
      status: 'closed',
      message: `This job is no longer accepting applications (status: ${job?.status || 'expired'}).`
    };
  } else if (activeExisting) {
    readiness = {
      readyForOneClick: false,
      status: 'already_applied',
      message: `You already applied to this role (${activeExisting.status}).`
    };
  } else if (missingMandatory.length === 0 && requirements.screeningQuestions.length === 0) {
    readiness = {
      readyForOneClick: true,
      status: 'ready',
      message: 'Your profile and resume meet all mandatory requirements. Ready for One-Click Apply!'
    };
  } else {
    readiness = {
      readyForOneClick: false,
      status: 'missing_info',
      message: `Complete ${missingMandatory.length} missing item${missingMandatory.length === 1 ? '' : 's'}${requirements.screeningQuestions.length ? ' and screening questions' : ''} to submit.`
    };
  }

  return {
    prefilled,
    requirements,
    missingMandatory,
    missingOptional,
    profileCompletionPercent,
    readiness,
    existingApplication: activeExisting ? { id: activeExisting.id, status: activeExisting.status, applied_at: activeExisting.applied_at } : null
  };
}

module.exports = {
  prepareApplication,
  buildJobRequirements,
  computeProfileCompletion
};
