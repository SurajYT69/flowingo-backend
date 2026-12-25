"""Public legal pages Meta App Review needs: /privacy, /terms, /data-deletion (plain HTML, no app frontend).
Contact address comes from CONTACT_EMAIL. Plain-language drafts: have a lawyer review before a public launch.
"""
import html
from flask import Blueprint, request
from .common import env, row

bp = Blueprint('legal', __name__)
UPDATED = '25 December 2026'

# One look for every page that people open without a login (also optin.py and mcp_oauth.py): readable at arm's length, 44 px to tap, boxes with 17 px text so iPhones do not zoom in.
CSS = """*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:#F7F8FC;color:#0F1426;font:16px/1.6 Geist,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;overflow-wrap:break-word}
main{max-width:720px;margin:0 auto;padding:28px 20px 72px}.logo{display:block;height:22px;width:auto;margin-left:-5px}
h1{font-size:28px;line-height:34px;font-weight:600;letter-spacing:-.03em;margin:24px 0 6px}h2{font-size:20px;line-height:26px;font-weight:600;letter-spacing:-.015em;margin:36px 0 8px}
p,li{color:#363E54;margin:0 0 12px}ul{margin:0 0 12px;padding-left:22px}li{margin-bottom:8px}b{font-weight:600;color:#0F1426}.muted{color:#535B73;font-size:15px}
a{color:#1B36D1;text-underline-offset:3px}code{background:#ECEFF6;padding:2px 6px;border-radius:6px;font-size:14px;white-space:nowrap}
nav{display:flex;flex-wrap:wrap;gap:0 20px;margin-top:14px}nav a{display:flex;align-items:center;min-height:44px;color:#535B73;font-size:16px;text-decoration:none}nav a:hover{color:#0F1426;text-decoration:underline}nav a[aria-current]{color:#0F1426;font-weight:500}
label{display:block;margin-top:16px;color:#363E54;font-size:15px;font-weight:500}label span{font-weight:400;color:#535B73}
input:not([type=checkbox]),textarea,select{display:block;width:100%;min-height:52px;margin-top:6px;padding:12px 14px;border:1px solid rgb(15 20 38/.45);border-radius:12px;background:#fff;color:#0F1426;font:inherit;font-size:17px;font-weight:400;line-height:26px}
input::placeholder,textarea::placeholder{color:#677087;opacity:1}select{appearance:none;padding-right:44px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23363E54' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 14px center/20px}
button,.btn{display:flex!important;align-items:center;justify-content:center;width:100%;min-height:52px!important;margin-top:20px;padding:10px 20px!important;border:0!important;border-radius:12px!important;background:#1B36D1!important;color:#fff!important;font:inherit!important;font-size:17px!important;font-weight:500!important;text-align:center;text-decoration:none;cursor:pointer}
button:hover,.btn:hover{background:#122596!important}.alt{background:#fff!important;color:#0F1426!important;border:1px solid rgb(15 20 38/.45)!important}.alt:hover{background:#F1F3F8!important}.stop{color:#B4232F!important}
:focus-visible{outline:3px solid rgb(27 54 209/.4);outline-offset:2px}@media (min-width:600px){main{padding-top:48px}button,.btn{width:auto;min-width:200px}h1{font-size:34px;line-height:41px}}"""
LOGO = '<img class="logo" src="/brand/flowingo-horizontal.svg" alt="Flowingo" height="22">'
LINKS = (('/privacy', 'Privacy'), ('/ai-privacy', 'How we use AI'), ('/terms', 'Terms'), ('/data-deletion', 'Data deletion'), ('/creator-removal', 'Creator removal'))


def shell(title, body, css=''):
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{title} · Flowingo</title><style>{CSS}{css}</style></head><body><main>{body}</main></body></html>')


def page(title, body):
    here = request.path.rstrip('/')
    nav = '<nav aria-label="Legal pages">' + ''.join(f'<a href="{p}"{" aria-current=page" if p == here else ""}>{t}</a>' for p, t in LINKS) + '</nav>'
    dated = '' if title == 'Creator removal' else f'<p class="muted">Last updated {UPDATED}</p>'
    if contact() not in body:  # the answers of the creator removal come as plain text: their address becomes a link too
        body = body.replace(html.escape(address()), contact())
    return shell(title, f'{LOGO}{nav}<h1>{title}</h1>{dated}{body}'), 200, {'Content-Type': 'text/html; charset=utf-8'}


CARD = """main{max-width:560px}.card{margin-top:24px;padding:24px 20px;background:#fff;border:1px solid rgb(15 20 38/.09);border-radius:20px}.card h1{margin-top:0;font-size:24px;line-height:30px}.card>:last-child{margin-bottom:0}
.box,.err,.ok{margin:16px 0;padding:14px 16px;border-radius:12px;font-size:16px;line-height:24px}.box{background:#F1F3F8;color:#363E54}.err{background:#FCEEEE;color:#A3262E}.ok{background:#E9F5F0;color:#0B5E40}.ok b{color:inherit}
.row{display:flex;flex-direction:column}.row button+button{margin-top:10px}label.check{display:flex;gap:12px;align-items:flex-start;min-height:44px;padding:10px 0;font-size:16px;font-weight:400;line-height:24px}.check input{flex:none;width:24px;height:24px;margin:0;accent-color:#1B36D1}
.meta{margin-top:16px;color:#535B73;font-size:15px;line-height:22px}@media (min-width:600px){.card{padding:32px}.row{flex-direction:row;gap:10px}.row button+button{margin-top:20px}}"""


def card(title, body, status=200):
    """One question on one small page: a creator who shares numbers, someone who allows an app."""
    return shell(title, f'{LOGO}<div class="card">{body}</div>', CARD), status, {'Content-Type': 'text/html; charset=utf-8'}


def address():
    return env('CONTACT_EMAIL', 'flowingo.in@gmail.com')


def contact():
    e = html.escape(address())
    return f'<a href="mailto:{e}">{e}</a>'


@bp.get('/ai-privacy')
@bp.get('/ai-privacy/')
def ai_privacy():
    return page('How we use AI', f"""
<p>Flowingo uses AI for first drafts, for the topic of a creator and for the numbers on screenshots. This page says which AI that is, what it gets and what it never gets. It is part of our <a href="/privacy">privacy policy</a>, where you also find your rights under India's Digital Personal Data Protection Act, 2023.</p>
<h2>Which AI, and what it gets</h2>
<p>We use <b>Google Gemini</b>. It runs at Google and gets only what is listed here:</p>
<ul>
<li><b>The topic of a creator.</b> When your team looks up a creator or updates the numbers, it gets the username, the public bio and the beginning of up to 8 recent captions. It answers with topic, language and style, and whether the posts suit brands.</li>
<li><b>Ideas for posts, and captions.</b> It gets what you type in, the names of your team and account, whether you are a brand or an agency, how your brand talks, the posts in your plan, and what worked so far: the first lines of your best posts, their type, time and length.</li>
<li><b>A suggestion for how your brand talks.</b> It gets the captions of up to 25 recent posts of your account.</li>
<li><b>First messages and briefs for creators.</b> It gets the creator's public profile and the first lines of 6 recent posts, your campaign with its dates and fees, how your brand talks, and what you type in.</li>
<li><b>Numbers on Insights screenshots.</b> It gets the picture a creator sent for a campaign, when someone in your team opens it.</li>
</ul>
<p>What Google may do with it is set out in the <a href="https://ai.google.dev/gemini-api/terms">terms for the Gemini API</a>: on the free level Google may use it to improve its products, on the paid level it does not.</p>
<p class="muted">The models are <code>gemini-flash-lite-latest</code> and, when it does not answer, <code>gemini-3.5-flash-lite</code>.</p>
<h2>What it never gets</h2>
<p>Chats and comments, the contact details people leave with you, the access to your Instagram account, and passwords. A public bio is sent as it is, also when a creator wrote an email address into it.</p>
<p>Sorting collaboration requests, checking posts for the advertising label and finding rude comments work with word lists inside Flowingo, without AI.</p>
<h2>What we keep</h2>
<p>What the AI wrote stays where you use it: a draft with its planned post, the numbers from a screenshot with the campaign, the topic with the public data of the creator. First messages and briefs for creators are not stored. When you ask us to delete your team, its drafts and numbers are deleted within 30 days.</p>
<h2>People decide, not the AI</h2>
<ul>
<li>Drafts and ideas are <b>only suggestions</b>. Flowingo never publishes a post, and it never sends the first message to a creator. Someone in your team does that.</li>
<li>Numbers from a screenshot count only after someone in your team has confirmed them.</li>
<li>The topic of a creator, and the hint whether the posts suit brands, show up without a check by a person. The usual price we show is worked out with the topic. Your team can change the topic.</li>
</ul>
<h2>Auto-replies work without AI</h2>
<ul>
<li>They send the words your team saved, and a few fixed sentences of ours, for example to ask again for an email or phone number.</li>
<li>They answer only people who commented, wrote or mentioned the account first. A comment gets one message, and one public reply if your team switched that on. After that they write only within 24 hours of the person's last message, as Meta's rules ask.</li>
<li>Anyone can answer <code>stop</code> or <code>delete</code> at any time. Both delete the contact details and link clicks of this person, and <code>delete</code> also deletes the stored chat.</li>
<li>Your team can check, pause, change or delete every auto-reply at any time.</li>
</ul>
<h2>Claude and other AI assistants you connect</h2>
<p>People in your team can connect Claude or another assistant to Flowingo. It gets what it asks for, with the rights that person had in the team on that day. That can include chats and contacts. It can change things only if the person allowed it. What its maker does with the data is up to their terms. The access lasts until an owner or admin removes it in Settings, under Other apps, or until nobody used it for 30 days.</p>
<h2>Questions, or something to delete</h2>
<p>Write to {contact()}, or see <a href="/data-deletion">Data deletion</a> and <a href="/creator-removal">Creator removal</a>.</p>""")


@bp.get('/privacy')
@bp.get('/privacy/')
def privacy():
    return page('Privacy policy', f"""
<p>Flowingo is an Instagram workspace for brands, agencies, creators and social media managers in India. This policy explains what we collect, why, and the choices you have.</p>
<h2>What we collect</h2>
<ul>
<li><b>Your account:</b> your name, email and profile picture from Google or Facebook when you sign in.</li>
<li><b>Cookies:</b> signing in with Google sets two cookies that only our server can read. One lasts about an hour. The other keeps you signed in for 60 days after you last used Flowingo. Signing in with an access key sets one cookie for a year. All of them are removed when you sign out.</li>
<li><b>Instagram accounts you connect:</b> profile details, posts, comments, messages and insights (reach, views, followers, audience age, gender and city) for the professional accounts you choose to connect through Meta's official login.</li>
<li><b>Public business data:</b> public profile and post numbers of Instagram Business and Creator accounts that you look up, read through Meta's official Business Discovery API.</li>
<li><b>Automation data:</b> comments and messages that trigger your automations, the replies sent, and any contact details people choose to share with you in those conversations (leads).</li>
<li><b>Direct messages:</b> when a workspace connects an account, we store the text of conversations people have with that account from then on, so the business can read and answer them in one place, with the person's Instagram name, handle, photo and follower count, and any tags or notes the business adds. We store that a photo, video or voice note was sent, not the file itself. Older chats are not imported. A message the person unsends is deleted from our copy.</li>
<li><b>Pictures for planned posts:</b> when your team adds a picture to a planned post, we store a small copy, so the people who approve the post can see it. We delete it 60 days after the date of the post, or at once when you remove the picture or the post.</li>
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
<p>Only service providers that run Flowingo for us: Supabase (database and login, Mumbai region), Vercel (hosting) and Google (Gemini, for the jobs listed under <a href="/ai-privacy">How we use AI</a>; it never gets conversations, comments or your leads' contact details). We share data with authorities only when the law requires it.</p>
<h2>How long we keep it</h2>
<p>We keep your data while your workspace is active. Stored conversations and flagged comments are deleted after 90 days, and the raw event records Instagram sends us after 30 days. Monthly client reports are kept until the workspace deletes them; their private links stop working on the date shown or when the workspace turns them off, and we count opens without storing who opened them. Disconnecting an Instagram account deletes its stored access. Cached public data is refreshed or removed on a schedule. When you ask us to delete your workspace, we delete your data within 30 days, except what the law requires us to keep.</p>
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
    return page('Creator removal', f"""
<p>Is this your Instagram account, and you want it out of Flowingo? Type your username. You get a short code to put in your bio for a minute, so we know the account is yours.</p>
<form method="post" action="/api/public/creator-removal">
<label>Instagram username<input name="username" required maxlength="31" placeholder="yourhandle" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
<label>Email <span>for a confirmation, if you like</span><input name="email" type="email" maxlength="200" autocomplete="email"></label>
<label>Reason <span>if you like</span><textarea name="reason" maxlength="1000" rows="3"></textarea></label>
<button type="submit">Get my code</button>
</form>
<h2>What happens then</h2>
<p>When we see the code in your bio, we delete every copy of the Instagram data we hold about the account (profile, posts, numbers, history) and block it, so nobody can look it up in Flowingo again.</p>
<h2>A personal or private account, or no access to the bio?</h2>
<p>Email {contact()} and we check another way that the account is yours.</p>
<h2>Where the data comes from</h2>
<p>Flowingo helps brands and agencies find creators. It reads public data of Business and Creator accounts through Meta's official Business Discovery API: profile details and recent public posts.</p>""")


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
<p>If you shared your contact details with a business through a Flowingo automation or a link-in-bio form, ask that business to delete them, or email {contact()} with the Instagram username, email or phone number you used.</p>""")
