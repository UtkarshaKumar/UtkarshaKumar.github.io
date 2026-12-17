# utkkumar.github.io

Personal website for Utkarsha Kumar's writing, projects, experience, and product work.

## Current structure

- `index.html`: identity, operating model, latest writing (5 teasers), then project teasers
- `about.html`: professional profile: current title, experience, focus, and credentials, with a quiet hiring summary in machine-readable files
- `contact.html`: on-site contact form (FormSubmit), direct email and LinkedIn links, and a live Cal.com scheduler for a 20-minute intro call
- `experience.html`: short work summary, problems, career and credentials
- `writing.html`: reverse-chronological writing index
- `projects.html`: projects and prototypes, written as static HTML so crawlers see them
- `llms.txt`: summary for AI assistants ([llmstxt.org](https://llmstxt.org/) format). The summary, Hire, Contact, and notes sections are hand-written: update them when the corresponding pages change.
- `scripts/sync_writing.py`: imports Notion and Medium content and generates local article pages using the shared site shell. Its `STATIC_PAGES` list feeds `sitemap.xml`.
- `scripts/sync_projects_and_llms.py`: runs after the writing sync. Writes featured GitHub repos (homepage set to this site; `PINNED_PROJECTS` first) into `projects.html`, the homepage, and `llms.txt`, and copies the writing list into `llms.txt`
- `scripts/build_search_index.py`: builds `search-index.json` from the published pages, including Hire and Contact
- `assets/styles.css`: shared light editorial design system with dark mode; self-hosted Bricolage Grotesque and Instrument Sans in `fonts/`, plus ET Book for essay reading pages
- `handoff.md`: current state and immediate next action

The hourly `writing_sync.yml` workflow updates writing pages. Individual import failures fall back to the original source URL instead of failing the full build. Homepage shows the latest 5 posts; the full list lives on `writing.html`.

## Contact form and scheduler

`contact.html` posts directly to `https://formsubmit.co/utkarshsinghinbox@gmail.com` with no secret in the repo. Spam protection is a hidden `_honey` field, a client-side timestamp trap (minimum 1.5 seconds), a FormSubmit `_blacklist` phrase filter, and `_captcha` set to false. FormSubmit does not offer per-form rate limits on this endpoint, so submissions are reviewed after delivery. The form is active as of 17 December 2026. A hidden `_url` field records the exact page URL, and the submit button shows a sending state because FormSubmit can take about 60 seconds to redirect back to `contact.html?sent=1`.

The scheduler embeds the live Cal.com event at `https://cal.com/utkarsha-kumar-iwyf1e/30min`. The event is configured for 30 minutes and the page labels the intro call as 20 minutes, with a note explaining the difference.

Keep inspiration references out of production comments and commit messages. Reuse requires attribution to the original author and repository.
