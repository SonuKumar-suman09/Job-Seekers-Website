# Role Permissions Matrix

| Capability | Candidate | Employer | Recruiter | Admin |
|---|---|---|---|---|
| Search Jobs & Public Companies | Yes | Yes | Yes | Yes |
| Profile, Resumes & Apply | Yes | Own Account | Own Account | Own Account |
| Track Own Applications & SSE | Yes | No | No | Yes |
| Edit Company Profile & Team | No | Own Company | Own Company | Yes |
| Post / Pause / Close Jobs | No | Own Company | Own Company | All |
| ATS Kanban, Notes, Interviews | No | Own Company | Own Company | All |
| Download Candidate Resume | Own Only | Own Applicants | Own Applicants | Authorized |
| Verify Companies & Moderate Jobs | No | No | No | Yes |
| Suspend Users & View Audit Logs | No | No | No | Yes |

Public registration strictly permits `candidate`, `employer`, and `recruiter` only (`admin` is rejected with HTTP `400`).
