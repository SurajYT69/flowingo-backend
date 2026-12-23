"""Public legal pages Meta App Review needs: /privacy, /terms, /data-deletion (plain HTML, no app frontend).
Contact address comes from CONTACT_EMAIL. Plain-language drafts: have a lawyer review before a public launch.
"""
import html
from flask import Blueprint, request
from .common import env, row

bp = Blueprint('legal', __name__)
UPDATED = '24 December 2026'

CSS = """body{margin:0;background:#FAFAFA;color:#14121F;font:15px/1.65 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}
main{max-width:720px;margin:0 auto;padding:56px 24px 80px}h1{font-size:28px;letter-spacing:-.02em;margin:0 0 4px}
h2{font-size:17px;margin:32px 0 8px}p,li{color:#3F3F46}.muted{color:#6E6E73;font-size:13px}a{color:#14121F}
nav{display:flex;gap:16px;font-size:13px;margin-bottom:40px}code{background:#F4F4F5;padding:2px 6px;border-radius:6px}"""


def page(title, body):
    nav = '<nav><a href="/privacy">Privacy</a><a href="/ai-privacy">AI Notice</a><a href="/terms">Terms</a><a href="/data-deletion">Data deletion</a><a href="/creator-removal">Creator removal</a></nav>'
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{title} · Flowingo</title><style>{CSS}</style></head><body><main>{nav}<h1>{title}</h1>'
            f'<p class="muted">Last updated {UPDATED}</p>{body}</main></body></html>'), 200, {'Content-Type': 'text/html; charset=utf-8'}


def contact():
    e = html.escape(env('CONTACT_EMAIL', 'flowingo.in@gmail.com'))
    return f'<a href="mailto:{e}">{e}</a>'


@bp.get('/ai-privacy')
@bp.get('/ai-privacy/')
def ai_privacy():
    return page('AI & LLM processor notice', f"""
<p>This supplemental notice explains how Flowingo uses AI models and third-party LLM processors, in plain language, in line with India's DPDP Act, 2023 and Meta's Platform Terms.</p>
<h2>LLM processor</h2>
<ul>
<li><b>Provider:</b> Google Gemini (<code>gemini-flash-lite-latest</code> / fallback <code>gemini-3.5-flash-lite</code>) for niche tagging, content ideas, caption drafts, brand voice suggestions, outreach briefs, reading the numbers on Insights screenshots creators send for a campaign, and compliance/collab triage.</li>
<li><b>What we never send:</b> lead emails, phone numbers, OAuth access tokens, or private passwords.</li>
<li><b>Retention:</b> Flowingo stores only generated outputs inside your workspace (deleted within 30 days of workspace deletion). API calls use paid/standard non-training API endpoints where applicable.</li>
</ul>
<h2>Human control & disclosure</h2>
<ul>
<li>AI drafts in Planner, Influencer Briefs, and Collab Triage are <b>suggestions only</b>. Flowingo never publishes posts or sends cold outreach autonomously.</li>
<li>DM automations send only replies configured by the workspace owner, inside Meta's official messaging rules and 24-hour window. People can reply <code>stop</code> or <code>delete</code> anytime to remove their lead record.</li>
<li>Workspace owners can review, pause, edit, or delete every automation rule anytime, and can revoke connected MCP AI assistants via OAuth token management.</li>
</ul>
<h2>External AI assistants (MCP)</h2>
<p>When a workspace owner explicitly connects Claude or another assistant via OAuth 2.1 or Bearer token, that assistant receives only the data returned by the tools the user invoked, scoped to the user's workspace role and <code>read</code>/<code>write</code> permission.</p>
<h2>Contact & deletion</h2>
<p>Questions or removal requests: {contact()} · <a href="/data-deletion">Data deletion</a> · <a href="/creator-removal">Creator removal</a>.</p>""")


@bp.get('/privacy')
@bp.get('/privacy/')
def privacy():
    return page('Privacy policy', f"""
<p>Flowingo is an Instagram workspace for brands, agencies, creators and social media managers in India. This policy explains what we collect, why, and the choices you have.</p>
<h2>What we collect</h2>
<ul>
<li><b>Your account:</b> your name, email and profile picture from Google or Facebook when you sign in.</li>
<li><b>Instagram accounts you connect:</b> profile details, posts, comments, messages and insights (reach, views, followers, audience age, gender and city) for the professional accounts you choose to connect through Meta's official login.</li>
<li><b>Public business data:</b> public profile and post numbers of Instagram Business and Creator accounts that you look up, read through Meta's official Business Discovery API.</li>
<li><b>Automation data:</b> comments and messages that trigger your automations, the replies sent, and any contact details people choose to share with you in those conversations (leads).</li>
<li><b>Direct messages:</b> when a workspace connects an account, we store the text of conversations people have with that account from then on, so the business can read and answer them in one place, with the person's Instagram name, handle, photo and follower count, and any tags or notes the business adds. We store that a photo, video or voice note was sent, not the file itself. Older chats are not imported. A message the person unsends is deleted from our copy.</li>
<li><b>Comments:</b> new comments are checked against a word list for abuse and spam. We keep only the ones it stops at, so the business can decide to hide them.</li>
<li><b>Link clicks:</b> when someone opens a link sent by an automation, we record that the link sent to that person was opened, and when. We do not store their IP address or device. Replying "delete" to the account removes this record, the stored conversation and any contact details shared in it.</li>
<li><b>Campaign pages for creators:</b> post links and Insights screenshots a creator sends through a private link from a brand. Google Gemini reads the numbers on a screenshot, and a person at the brand confirms them before they count. Screenshots are deleted 30 days after the brand's decision, or 90 days after upload if there is none. The confirmed numbers stay with the campaign.</li>
<li><b>Link-in-bio pages:</b> visits and button taps are counted as daily totals. We do not store who visited, their IP address or device. If you fill in a contact form there, your email or phone number and your consent are stored for that business. To stop form abuse we keep a scrambled code of your network for up to 3 days; it cannot be turned back into an IP address.</li>
</ul>
<h2>How we use it</h2>
<ul>
<li>To show your analytics, reports, competitor benchmarks and creator search inside your workspace.</li>
<li>To run the comment and message automations you set up, and only those.</li>
<li>To show your inbox and send the replies your team writes, through Instagram's official messaging API. Messages are not used to train AI and are not sent to Google Gemini.</li>
<li>To keep the service secure and working.</li>
</ul>
<h2>Meta Platform Data</h2>
<p>Data we receive from Meta's APIs is used only to provide Flowingo to the workspace that requested it. We do <b>not</b> sell it, do not use it for advertising, do not share it with data brokers, and do not combine it across customers to build profiles of people. Lookups stay inside the workspace that made them. Access tokens are stored encrypted. We follow the Meta Platform Terms and Developer Policies.</p>
<h2>Who we share with</h2>
<p>Only service providers that run Flowingo for us: Supabase (database and login, Mumbai region), Vercel (hosting) and Google (Gemini, for tagging niches and drafting captions; we do not send your leads' contact details to it). We share data with authorities only when the law requires it.</p>
<h2>How long we keep it</h2>
<p>We keep your data while your workspace is active. Stored conversations and flagged comments are deleted after 90 days, and the raw event records Instagram sends us after 30 days. Monthly client reports are kept until the workspace deletes them; their private links stop working on the date shown or when the workspace turns them off, and we count opens without storing who opened them. Disconnecting an Instagram account deletes its stored access. Cached public data is refreshed or removed on a schedule. When you delete your workspace or ask us to, we delete your data within 30 days, except what the law requires us to keep.</p>
<h2>Your rights</h2>
<p>You can ask to see, correct, export or delete your data, and withdraw consent at any time, in line with India's Digital Personal Data Protection Act, 2023. People whose details were captured as leads can ask the workspace owner, or us, to delete them. See <a href="/data-deletion">Data deletion</a>.</p>
<h2>Security</h2>
<p>Encrypted connections, encrypted tokens, row-level security on our database, and access limited to people who need it. If a breach affects you, we will tell you and the Data Protection Board as the law requires.</p>
<h2>Contact</h2>
<p>Questions or requests: {contact()}.</p>""")


@bp.get('/terms')
@bp.get('/terms/')
def terms():
    return page('Terms of service', f"""
<p>By using Flowingo you agree to these terms.</p>
<h2>The service</h2>
<p>Flowingo gives you Instagram analytics, competitor benchmarks, creator discovery, campaign tracking, a content planner and comment/message automation, using Meta's official APIs only. Flowingo is in an invite-only beta; features may change.</p>
<h2>Your responsibilities</h2>
<ul>
<li>Connect only Instagram accounts you own or are authorised to manage.</li>
<li>Follow Instagram's Community Guidelines, Meta's terms, ASCI advertising rules and Indian law. Disclose paid partnerships.</li>
<li>Do not use automations for spam, unsolicited messages, misleading content or to collect data people did not agree to give. Show a clear consent line when you collect contact details.</li>
<li>Keep your login secure. You are responsible for activity in your workspace.</li>
</ul>
<h2>Limits</h2>
<p>Meta sets rate limits and may change or remove API features; some numbers (for example views on carousels, stories) are not available. Estimates such as cost per reel are guidance, not offers. We provide the service "as is" and are not liable for indirect losses or for decisions made from the data.</p>
<h2>Ending</h2>
<p>You can stop using Flowingo and ask us to delete your data at any time. We may suspend workspaces that break these terms or Meta's policies.</p>
<h2>Contact</h2>
<p>{contact()}</p>""")


@bp.get('/creator-removal')
@bp.get('/creator-removal/')
def creator_removal():
    field = 'display:block;width:100%;max-width:420px;padding:10px 12px;margin:6px 0 16px;border:1px solid rgba(0,0,0,.12);border-radius:10px;font:inherit'
    return page('Creator removal', f"""
<p>Flowingo helps brands and agencies find Instagram creators using public data from Business and Creator accounts, read through Meta's official
Business Discovery API (profile details and recent public posts). If this is your account and you want it removed, enter your username below.</p>
<p>To make sure only the account owner can do this, we give you a short code to add to your Instagram bio for a minute. Once we see it,
we delete every copy of the Instagram data we hold about the account (profile, posts, numbers, history) and block it from future lookups in
Flowingo. Personal or private account, or no access to the bio? Email {contact()} and we will check another way.</p>
<form method="post" action="/api/public/creator-removal">
<label>Instagram username<input name="username" required maxlength="31" placeholder="yourhandle" style="{field}"></label>
<label>Email (optional, for a confirmation)<input name="email" type="email" maxlength="200" style="{field}"></label>
<label>Reason (optional)<textarea name="reason" maxlength="1000" rows="3" style="{field}"></textarea></label>
<button type="submit" style="background:#14121F;color:#fff;border:0;border-radius:10px;padding:10px 18px;font:inherit;cursor:pointer">Get my code</button>
</form>""")


@bp.get('/data-deletion')
@bp.get('/data-deletion/')
def data_deletion():
    code = request.args.get('code', '')
    status = ''
    if code:
        r = row('select requested_at, done_at from deletion_requests where code = ?', (code,))
        status = (f'<p><b>Request {html.escape(code)}:</b> ' + ('completed.' if r and r['done_at'] else 'received, in progress.' if r else 'not found.') + '</p>')
    return page('Data deletion', f"""{status}
<h2>Remove Flowingo from your Instagram or Facebook</h2>
<p>On Instagram: Settings → Apps and websites → Active → Flowingo → Remove. On Facebook: Settings → Business integrations → Flowingo → Remove. Meta then tells us and we delete the stored access and the messages and comments we received for that account. You will get a confirmation code you can check on this page.</p>
<h2>Delete everything</h2>
<p>Email {contact()} from the address you sign in with and write "Delete my Flowingo data". We delete your account, workspaces, connected accounts, automations and leads within 30 days and confirm by email.</p>
<h2>If you are a lead</h2>
<p>If you shared your contact details with a business through a Flowingo automation or a link-in-bio form, ask that business to delete them, or email us with the Instagram username, email or phone number you used.</p>""")
