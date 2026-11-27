# CareerHub — Job Seeker Website

A browser-based job discovery and application-tracking website built as a frontend project. The application includes job search, filters, saved listings, application forms, profile/dashboard views, and browser-side persistence.

## Live demo

[Open the deployed website](https://job-seeker-website-black.vercel.app/)

## Features documented in the project

- Browse and search job listings by keywords and categories.
- Filter listings and save jobs for later.
- View job details and follow application links.
- Use registration, login, profile, and dashboard interfaces.
- Track saved jobs and application-related information in browser storage.
- Use responsive layouts and interactive UI elements.

## Architecture

```text
Browser
  |
  +--> HTML pages and CSS styles
  |
  +--> JavaScript page modules
          |
          +--> DOM interactions and form validation
          +--> Job search and filtering
          +--> localStorage persistence
          +--> External company career links
```

This repository is a client-side application. The current documented implementation uses browser storage; it does not provide a server-backed user database or secure production authentication service. Do not enter real passwords, personal information, or sensitive resumes into a public demo.

## Technology stack

- HTML5
- CSS3
- Vanilla JavaScript
- Tailwind CSS utilities / CDN styling where used
- Browser localStorage
- Express dependency (see `package.json`)
- Vercel deployment configuration

## Run locally

From the cloned repository root, enter the application directory:

```bash
cd "Desktop/Project/job seeker website"
```

Start a simple static server with Python:

```bash
python -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) and navigate to the page files in the project.

The repository contains an Express dependency but does not currently document a package start script. The Python static server is the simplest local preview option.

## Screenshots

The repository does not currently include verified product screenshots. Add real captures of the homepage, job search, application form, and dashboard under a `screenshots/` directory, then embed them here. Placeholder images have intentionally not been used.

## Repository layout

The application is stored under `Desktop/Project/job seeker website/` rather than directly at the repository root. It contains the HTML pages, CSS stylesheets, JavaScript modules, assets, deployment configuration, and this README.

## Known limitations

- User and application data are stored in the browser, so they are local to that browser/device and can be cleared.
- Client-side login and registration interfaces should not be represented as secure server-side authentication.
- Job listings and company links should be checked before being treated as current vacancies.
- No verified screenshot gallery or public API integration is included in this README.

## Author

**Sonu Kumar Suman** · [GitHub](https://github.com/SonuKumar-suman09) · [Portfolio](https://sonu123.vercel.app/)
