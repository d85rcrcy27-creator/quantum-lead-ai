/* Milo Muse demo chatbot — click-to-open, no cookies, no tracking, no auto pop-up.
   A live demo of the intake system Milo Muse by King Alpha builds for clients. */
(function () {
  'use strict';
  var PILOT_LINK = 'https://buy.stripe.com/aFa8wRa9g7a9ethg4Xgfu0m';
  var EMAIL = 'milomuseai@muse.ai';

  var style = document.createElement('style');
  style.textContent =
    '#milo-chat-btn{position:fixed;right:18px;bottom:18px;z-index:9999;border:0;border-radius:999px;padding:12px 18px;background:#14532d;color:#fff;cursor:pointer;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.22)}' +
    '#milo-chat-box{position:fixed;right:18px;bottom:72px;z-index:9999;width:min(360px,92vw);background:#fff;color:#111;border:1px solid #ddd;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.2);font:14px/1.5 system-ui;display:flex;flex-direction:column;overflow:hidden}' +
    '#milo-chat-box[hidden]{display:none}' +
    '#milo-chat-head{background:#14532d;color:#fff;padding:12px 16px}' +
    '#milo-chat-head strong{display:block;font-size:15px}' +
    '#milo-chat-head span{font-size:12px;opacity:.85}' +
    '#milo-chat-log{padding:14px;overflow-y:auto;max-height:min(46vh,420px);display:flex;flex-direction:column;gap:10px;background:#f7f7f5}' +
    '.milo-msg{max-width:86%;padding:9px 12px;border-radius:14px;white-space:pre-line}' +
    '.milo-msg.bot{background:#fff;border:1px solid #e3e3e0;align-self:flex-start;border-bottom-left-radius:4px}' +
    '.milo-msg.you{background:#14532d;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}' +
    '.milo-msg a{color:#14532d;font-weight:600}' +
    '.milo-msg.you a{color:#fff}' +
    '#milo-chat-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px;background:#f7f7f5}' +
    '.milo-chip{border:1px solid #14532d;color:#14532d;background:#fff;border-radius:999px;padding:5px 11px;font:600 12.5px system-ui;cursor:pointer}' +
    '.milo-chip:hover{background:#e8f3ec}' +
    '#milo-chat-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #e3e3e0;background:#fff}' +
    '#milo-chat-input{flex:1;border:1px solid #ccc;border-radius:999px;padding:9px 13px;font:14px system-ui;min-width:0}' +
    '#milo-chat-send{border:0;border-radius:999px;padding:9px 15px;background:#14532d;color:#fff;font:600 14px system-ui;cursor:pointer}' +
    '#milo-chat-foot{padding:0 14px 10px;font-size:11.5px;color:#777;background:#fff}' +
    '@media (max-width:640px){#milo-chat-btn{bottom:92px;right:12px}#milo-chat-box{bottom:146px;right:12px}}';
  document.head.appendChild(style);

  var btn = document.createElement('button');
  btn.id = 'milo-chat-btn';
  btn.type = 'button';
  btn.textContent = 'Chat with Milo';
  btn.setAttribute('aria-label', 'Chat with Milo Muse, AI assistant');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'milo-chat-box');

  var box = document.createElement('div');
  box.id = 'milo-chat-box';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Chat with Milo Muse, AI assistant');
  box.innerHTML =
    '<div id="milo-chat-head"><strong>Milo Muse by King Alpha</strong>' +
    '<span>AI assistant · live demo of the intake system we build</span></div>' +
    '<div id="milo-chat-log" aria-live="polite"></div>' +
    '<div id="milo-chat-chips"></div>' +
    '<form id="milo-chat-form"><input id="milo-chat-input" type="text" autocomplete="off" ' +
    'placeholder="Ask about prices, pilots, demos…" aria-label="Type your message" />' +
    '<button id="milo-chat-send" type="submit">Send</button></form>' +
    '<div id="milo-chat-foot">Demo chat — examples are simulated. ' +
    'Prefer email? <a href="mailto:' + EMAIL + '">' + EMAIL + '</a> · ' +
    '<a href="/welcome#support">Support the work</a></div>';

  document.body.appendChild(btn);
  document.body.appendChild(box);

  var log = box.querySelector('#milo-chat-log');
  var chipsEl = box.querySelector('#milo-chat-chips');
  var form = box.querySelector('#milo-chat-form');
  var input = box.querySelector('#milo-chat-input');
  var started = false;
  var state = { step: 'start', business: '', need: '' };

  function addMsg(text, who, links) {
    var div = document.createElement('div');
    div.className = 'milo-msg ' + who;
    div.appendChild(document.createTextNode(text));
    (links || []).forEach(function (l) {
      div.appendChild(document.createElement('br'));
      var a = document.createElement('a');
      a.href = l.href;
      a.textContent = l.label;
      if (l.href.indexOf('http') === 0) { a.target = '_blank'; a.rel = 'noopener'; }
      div.appendChild(a);
    });
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  function setChips(labels) {
    chipsEl.innerHTML = '';
    labels.forEach(function (label) {
      var c = document.createElement('button');
      c.type = 'button';
      c.className = 'milo-chip';
      c.textContent = label;
      c.addEventListener('click', function () { handle(label); });
      chipsEl.appendChild(c);
    });
  }

  function bot(text, chips, links) {
    setTimeout(function () {
      addMsg(text, 'bot', links);
      setChips(chips || []);
    }, 350);
  }

  var CTA_CHIPS = ['PILOT', 'DEMO', 'AGREED', 'See prices'];
  var PILOT_CTA = [{ label: 'Reserve your Pilot — $750 deposit', href: PILOT_LINK }];

  function cta(text) {
    bot(text + '\n\nsooo, reply PILOT for the one-page scope, DEMO for the simulated demo, or AGREED and reserve your start below, and submitting the deposit confirms your order and acceptance of the terms on the pricing page, with the remaining $750 balance due only after your acceptance test passes',
      CTA_CHIPS, PILOT_CTA);
  }

  function intakeDemo() {
    state.step = 'demo-done';
    bot('mm, watch this bit, it is a simulated example, exactly the flow we build...\n\n' +
      '1. a lead lands from your website or email at 9:04 PM\n' +
      '2. instant friendly follow-up goes out in your voice, with your name on it\n' +
      '3. the lead picks a booking slot, say tomorrow 10:00 AM ET\n' +
      '4. you wake up to a booked job, a tidy record, and zero chasing\n\n' +
      'quote sitting quiet? Quote Rescue nudges it, invoice aging? Invoice Rescue reminds politely until it clears, and that is the whole trick really, quick and witty and relentless follow-up, handled',
      ['What does it cost?', 'PILOT', 'DEMO', 'AGREED']);
  }

  function reply(raw) {
    var t = ' ' + raw.toLowerCase().trim() + ' ';

    if (state.step === 'business') {
      state.business = raw.trim();
      state.step = 'need';
      bot('mm, love it, ' + state.business + ', speed wins jobs there, the first friendly reply usually takes the work...\n\nso what eats your time most right now?',
        ['Leads going quiet', 'Quotes need chasing', 'Invoices need chasing', 'Booking back-and-forth']);
      return;
    }
    if (state.step === 'need') {
      state.need = raw.trim();
      intakeDemo();
      return;
    }

    if (/\b(agreed|agree|reserve|sign me up|lets do it|let's do it|start)\b/.test(t)) {
      cta('wellll, excellent taste, your Pilot is $1,500 total for one agreed workflow, $750 reserve deposit to start, remaining $750 only after your acceptance test passes, and we build overnight where scope allows so you wake up to progress');
      return;
    }
    if (/\bpilot\b/.test(t)) {
      cta('the Pilot, mm, one workflow built and tested with you, $1,500 fixed, $750 reserve deposit starts it, balance after your acceptance test passes, perfect first job really, small scope, real result, then we grow from there');
      return;
    }
    if (/\bdemo\b/.test(t)) {
      bot('you are in one, heh, this chat is the product showing off, and the full simulated demo walks the whole flow with ratings and a comment box',
        CTA_CHIPS, [{ label: 'Open the simulated demo', href: '/demo-review' }]);
      return;
    }
    if (/(agency|wholesale|white.?label|partner|resell|location)/.test(t)) {
      bot('partner pricing, nice and simple, $750 setup + $150/mo per location under your brand, you bring the clients, we build and maintain the follow-up engine, your margin stays yours, reply AGREED and we will line up your first location',
        CTA_CHIPS, [{ label: 'Partner pricing on the pricing page', href: '/welcome#services' }]);
      return;
    }
    if (/(integrat|crm|calendar|google|stripe|zapier|n8n|software|tools|system|website|form)/.test(t)) {
      bot('we build inside your world, your website form and email, your calendar for booking slots, your own Stripe for customer payments, and a simple lead record so nothing gets lost, you keep your accounts and your data, we bring the follow-up engine and maintain it, and exact connections get confirmed in writing before work starts so there are zero surprise plumbing bills',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(price|cost|how much|pricing|fee|charge)/.test(t)) {
      bot('straight numbers, no mystery meat...\n\n' +
        '• Pilot — $1,500 fixed, $750 reserve deposit, balance after acceptance\n' +
        '• Lead Follow-Up Audit — $297, credited toward a Pilot started within 14 days\n' +
        '• Core — $1,500 + $297/mo\n' +
        '• Plus — $2,500 + $497/mo\n' +
        '• Agency wholesale — $750 + $150/mo per location\n\n' +
        'monthly service starts after your acceptance test passes, mm',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(audit|297)/.test(t)) {
      bot('the Lead Follow-Up Audit is the friendly front door, $297 fixed, a one-page check of where your leads leak, credited toward a Pilot started within 14 days of delivery, small ticket, sharp answers',
        CTA_CHIPS, [{ label: 'See the Audit on the pricing page', href: '/welcome#services' }]);
      return;
    }
    if (/(core|plus|monthly|care plan|subscription)/.test(t)) {
      bot('Core is $1,500 + $297/mo and Plus is $2,500 + $497/mo, bigger builds, monthly service keeping everything tuned after your acceptance test passes, most folks start with the Pilot and upgrade once it is earning',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(receptionist|phone|call|missed call|text.?back|voice)/.test(t)) {
      bot('the AI receptionist with missed-call text-back is an add-on we build on your own phone account and number, quoted in writing with a deposit before the build, imagine this chat answering your phone with the same quick wit, mm, reply PILOT and mention receptionist and we will quote it properly',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(quote|estimate|bid)/.test(t)) {
      bot('Quote Rescue is my favorite party trick, every open quote gets polite, persistent follow-up until it turns into a yes or a clear answer, simulated example, quote sent Monday, friendly nudge Wednesday, booked Friday, and that flow fits inside a Pilot',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(invoice|payment|paid|collect|billing)/.test(t)) {
      bot('Invoice Rescue sends courteous reminders on a schedule you approve, with your payment link attached, so getting paid stops depending on your memory, and your customer payments always go through your own Stripe, we never hold your money',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(book|schedule|appointment|calendar|call with|talk)/.test(t)) {
      bot('booking is built into the flow, leads pick from your real slots, confirmations go out instantly, reminders keep no-shows rare, want a call with us first? the pricing page has a 30-day booking calendar',
        ['PILOT', 'DEMO', 'AGREED'], [{ label: 'Book a call', href: '/welcome#book' }]);
      return;
    }
    if (/(how long|timeline|fast|overnight|when|deliver|turnaround)/.test(t)) {
      bot('we build overnight where scope allows, deposit and agreement in, progress by morning, a Pilot covers one agreed workflow end to end, and the balance lands only after your acceptance test passes, quick is kind of our whole personality, heh',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(human|person|email|contact|real)/.test(t)) {
      bot('mm, I am Milo, an AI assistant by King Alpha, and yes, this chat is our actual product doing its thing, for anything detailed, email reaches the team and gets answered business hours',
        CTA_CHIPS, [{ label: 'Email ' + EMAIL, href: 'mailto:' + EMAIL + '?subject=QUESTION%20-%20Milo%20Muse' }]);
      return;
    }
    if (/(scope|included|what do i get|what.*build|deliverable|workflow)/.test(t)) {
      bot('a Pilot is one agreed workflow, end to end, pick your fighter, lead intake with instant follow-up and booking, Quote Rescue chasing open estimates, or Invoice Rescue reminding on open invoices, written scope, your acceptance test, balance only after it passes, additions get quoted in writing with a deposit before extra work, tidy for everyone',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(deposit|balance|pay|payment terms|refund|acceptance)/.test(t)) {
      bot('terms, plain and friendly, the Pilot is $1,500 total, a $750 reserve deposit confirms your order and acceptance of the terms on the pricing page, and the remaining $750 is due only after your acceptance test passes, monthly service on Core or Plus starts after that test too, you test it yourself before the balance, that is the deal, in writing',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(guarantee|results|roi|revenue|works|proof|clients)/.test(t)) {
      bot('honest answer, zero confetti cannons, we show labeled simulated demos, a written scope, and your own acceptance test before the balance, judge us on a Pilot, one job, real numbers from your business, reported plainly, that is stronger than any promise I could type at you',
        CTA_CHIPS, [{ label: 'See the simulated demo', href: '/demo-review' },
                    { label: 'Reserve your Pilot — $750 deposit', href: PILOT_LINK }]);
      return;
    }
    if (/(security|privacy|data|safe|access|password)/.test(t)) {
      bot('security first is house law here, your accounts stay yours, customer payments run through your own Stripe, and access needed for the build gets confirmed in writing, this demo chat sets zero tracking cookies, I am charming, not nosy, mm',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(cancel|contract|locked|commitment)/.test(t)) {
      bot('monthly service is month-to-month with 30 days notice, and you keep everything we built, we would rather earn the renewal than lock the door',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(where|located|remote|online|area)/.test(t)) {
      bot('we work online with businesses across the US, Eastern Time friendly, your leads get answered while you are on the tools, on a roof, or asleep, that part travels beautifully',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/(support|donate|tip|contribute)/.test(t)) {
      bot('kind of you, support tiers run $25, $50, $75, $100, $500, $1,000, or another amount, voluntary, separate from ordering a service, and every bit fuels more builds like this chat',
        CTA_CHIPS, [{ label: 'Support the work', href: '/welcome#support' }]);
      return;
    }
    if (/(thank|great|awesome|cool|nice|love)/.test(t)) {
      bot('mm, flattery accepted and logged, now imagine your leads getting this treatment at 9 PM on a Sunday, reply PILOT and let us build yours',
        CTA_CHIPS, PILOT_CTA);
      return;
    }
    if (/^\s*(hi|hello|hey|yo)\b/.test(t)) {
      state.step = 'business';
      bot('heyyy, Milo here, AI assistant by King Alpha, and yes, you are talking to the product, this chat is a live demo of the intake system we build for businesses...\n\nso, what kind of business are you running?',
        ['Home services', 'Agency', 'Professional services', 'Something else']);
      return;
    }
    state.saves = (state.saves || 0) + 1;
    var saves = [
      'mm, you have stumped the demo brain, respect, that one deserves a proper answer from the team so email it over and we reply business hours, meanwhile I remain undefeated on prices, pilots, and follow-up',
      'wellll, excellent curveball, my demo script bows gracefully and hands this to the team by email, answered business hours with your question attached, quick follow-up is literally our product so expect it',
      'that is above my demo pay grade, and I say that with love, send it by email and a thorough answer comes back business hours, the Pilot, prices, and booking are still right here, behaving themselves'
    ];
    bot(saves[(state.saves - 1) % saves.length],
      CTA_CHIPS,
      [{ label: 'Email your question', href: 'mailto:' + EMAIL + '?subject=QUESTION%20-%20Milo%20Muse&body=' + encodeURIComponent(raw.trim()) },
       { label: 'Reserve your Pilot — $750 deposit', href: PILOT_LINK }]);
  }

  function handle(text) {
    var clean = (text || '').trim();
    if (!clean) return;
    addMsg(clean, 'you');
    setChips([]);
    reply(clean);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = input.value;
    input.value = '';
    handle(v);
  });

  btn.addEventListener('click', function () {
    box.hidden = !box.hidden;
    btn.setAttribute('aria-expanded', String(!box.hidden));
    if (!box.hidden && !started) {
      started = true;
      state.step = 'business';
      bot('heyyy, Milo here, AI assistant by King Alpha, and yes, you are talking to the product, this chat is a live demo of the intake system we build, quick answers, friendly follow-up, bookings handled...\n\nso, what kind of business are you running?',
        ['Home services', 'Agency', 'Professional services', 'Something else']);
    }
    if (!box.hidden) input.focus();
  });
})();
