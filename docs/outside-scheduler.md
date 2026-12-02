# Reliable price checks with an outside scheduler

GitHub's own `schedule:` trigger is best-effort: on 01-12-2026 it ran twice in the morning and
then skipped every check for over six hours, so the afternoon's published auction never
reached the site. A free outside scheduler fixes this by starting the workflow every 15 minutes
through the GitHub API. The workflow's own schedule stays as a backup.

Runs started this way send `{"source": "scheduler"}`; they check the Spices Board and only
commit and deploy when new results arrive.

## 1. Create a GitHub token that can only start this workflow

1. GitHub → your picture → **Settings** → **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. **Token name:** `elakka-scheduler`. **Expiration:** e.g. 1 year (put a reminder in your
   calendar to renew it; checks stop when it expires).
3. **Repository access:** *Only select repositories* → `kariyachan/elakka-today`.
4. **Permissions → Repository permissions → Actions:** *Read and write*. Leave everything else
   as *No access* (GitHub adds read-only *Metadata* automatically).
5. **Generate token** and copy it. You will only see it once. Don't put it in the repository or
   share it in chat.

This token can start and read workflow runs in this one repository, nothing else. You can revoke
it at any time on the same page.

## 2. Create the scheduled job (cron-job.org, free)

1. Sign up at <https://cron-job.org> and choose **Create cronjob**.
2. **Title:** `Elakka Today price check`
3. **URL:** `https://api.github.com/repos/kariyachan/elakka-today/actions/workflows/deploy-pages.yml/dispatches`
4. **Execution schedule:** *Custom* → every 15 minutes, hours 9 to 20, days Monday to Saturday.
   **Time zone:** Asia/Kolkata.
5. **Advanced** tab:
   - **Request method:** `POST`
   - **Headers:**
     | Key | Value |
     |---|---|
     | `Accept` | `application/vnd.github+json` |
     | `Authorization` | `Bearer <your token>` |
     | `X-GitHub-Api-Version` | `2022-11-28` |
     | `Content-Type` | `application/json` |
   - **Request body:** `{"ref":"main","inputs":{"source":"scheduler"}}`
6. Save, then use **Test run**. A good response is **HTTP 204** (no content), and a new
   *Deploy to GitHub Pages* run appears in the repository's **Actions** tab within a minute.

If the test returns 401 or 403, the token is wrong or lacks *Actions: Read and write*; 404 means
the URL or repository name is wrong; 422 means the body is wrong.

## Notes

- Each run takes about a minute of GitHub Actions time; public repositories don't pay for this.
- The nightly 21:00 IST full refresh still comes from the workflow's own schedule. To make that
  reliable too, add a second cron-job.org job at 21:00 with body
  `{"ref":"main","inputs":{"source":"scheduler","full":"true"}}`.
- The Android app also reads the Spices Board's latest-price page directly when the website's
  data is more than 15 minutes old, so phones show a new auction even if a check is missed.
