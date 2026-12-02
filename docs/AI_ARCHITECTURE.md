# AI Intelligence Architecture

Implemented in [services/aiEngine.js](file:///D:/Job-Seekers-Website-main/Job-Seekers-Website-main/services/aiEngine.js):

1. **Explainable Job Matching (`GET /api/jobs/:id/match`)**:
   - Weighted model: `50%` Technical Skills, `20%` Experience, `15%` Education, `15%` Location/Work Mode.
   - Returns `matchedSkills`, `missingSkills`, and a human-readable explanation.
2. **Resume Parsing (`POST /api/ai/parse-resume`)**:
   - Extracts candidate skills, email, Indian phone number, and graduation year with `requiresUserConfirmation: true` before saving.
3. **AI Interview Coach (`POST /api/ai/interview-prep`)**:
   - Generates role-specific architecture, problem-solving, technical skill, and behavioral practice questions.
4. **AI Career Copilot (`GET /api/ai/career-copilot`)**:
   - Aggregates skill demand across active marketplace roles to highlight high-impact skills to learn.

## AI Safeguards
- Never fabricates candidate skills or qualifications.
- Never guarantees interviews or selection.
- Never uses protected/sensitive personal attributes in ranking.
