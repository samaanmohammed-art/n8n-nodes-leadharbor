# n8n-nodes-leadharbor

n8n community nodes for three pay-per-event Apify Actors by [LeadHarbor](https://apify.com/leadharbor):

| Node | What you get | Price on Apify (free plan, Dec 2026) |
|---|---|---|
| **Google Maps Email Extractor** | Local businesses by type + city (or any Google Maps dataset you already have) with an MX-checked email, owner name when published, phone, website, rating, socials | $1.50 per 1,000 rows with an email. Search mode also runs a Google Maps search Actor billed by Apify (about $0.07 per 1,000 places). With **Only Rows With Email** on (the default), businesses without an email are not returned or billed. If you turn it off, every row is billed. |
| **LinkedIn Jobs Scraper** | Public LinkedIn job postings, no login or cookies. Filtered-out jobs are free. Optional company data, only-new-jobs for schedules | $0.60 per 1,000 jobs. Full job details add $1 per 1,000 |
| **YouTube Channel Email Finder** | Website, social links and any email the creator wrote in the channel description, from public About pages, logged out | $2.50 per 1,000 channels with contacts, plus $0.001 per run; channels with no contacts are free |

All three nodes can be used as **AI Agent tools** (`usableAsTool`).

## Installation

Self-hosted n8n: **Settings > Community Nodes > Install**, enter `n8n-nodes-leadharbor`, tick the risk box, **Install**.
Docs: https://docs.n8n.io/integrations/community-nodes/installation/

## Credentials

1. Create a free Apify account at https://apify.com (it includes monthly free credit).
2. Apify Console > **Settings > API & Integrations** > copy your **Personal API token**.
3. In n8n: **Credentials > New > LeadHarbor (Apify) API**, paste the token, **Save**. n8n tests it against `GET /v2/users/me`.

Runs are billed to your own Apify account at the Actor's Store price.

## How it works

Each node starts the Actor on your Apify account, waits until the run has ended and returns one n8n item per result row. **Run Time Limit** (30 minutes by default, 60 at most) stops a run that takes too long; close to the limit the Actor ends by itself, returns the rows it has, and the node shows a warning when the Actor reports that it stopped early. If a run fails, the error links to it, and rows saved before the failure stay in Apify. Cancelling the n8n execution stops the Apify run, and no further run is started.

Each input item starts its own paid run. To save money: put several channels or keywords in one item, leave **Retry On Fail** off (every retry is a new paid run), and with more than one item set **On Error** to **Continue**, so one failed item does not hide the rows of the others.

## Example workflows

**Local leads to Google Sheets:** Form Trigger (business type, city) > Google Maps Email Extractor > Filter `emailStatus` is not `invalid` (`risky-role` = shared addresses such as info@, `unverified` = the check could not be done) > Google Sheets Append.

**Daily new remote jobs to Slack:** Schedule Trigger (daily) > LinkedIn Jobs Scraper (keywords, Workplace Type = Remote, Additional Options > Only Jobs Not Received Before = on) > Slack Send Message.

**Creator outreach list:** Google Sheets (channel handles) > YouTube Channel Email Finder > Filter `emailsInDescription` is not empty > Airtable or HubSpot.

## Limits

- The Maps email check is MX (domain-level). It confirms the domain receives mail, not that the inbox exists.
- The YouTube node reads public About pages only. It does not unlock the "View email address" button that YouTube hides behind a sign-in and captcha, so it returns emails only when the creator wrote one in the description.
- LinkedIn no longer filters on workplace type itself. When you pick one, the Actor reads each job page and drops jobs that do not fit; jobs that do not say are kept.
- LinkedIn can rate-limit its public guest endpoint; the Actor switches to Apify proxy if blocked.

## Links

- Actors: https://apify.com/leadharbor/google-maps-verified-email-scraper · https://apify.com/leadharbor/linkedin-jobs-scraper · https://apify.com/leadharbor/youtube-channel-contact-finder
- Agent skills: https://github.com/samaanmohammed-art/leadharbor-apify-skills

## License

MIT
