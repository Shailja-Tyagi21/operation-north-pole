/* Big screen: shows the shared game state; the host (or Head Elf) drives it. */
(function () {
  'use strict';

  const { h, post, connect, Stage, simple } = NP;
  const KEY = new URLSearchParams(location.search).get('key') || '';
  const $ = (id) => document.getElementById(id);
  const stage = new Stage($('stage'));
  let S = null;
  let board = null;
  let selectedElf = null;
  let controlsKey = '';
  let stripKey = '';

  NP.snow($('snow'), 90);

  // ------------------------------------------------------------ plumbing

  async function runControl(c) {
    SFX.unlock();
    if (c.confirm && !window.confirm(c.confirm)) return;
    const res = await post('/api/host', { key: KEY, action: c.action });
    if (!res.ok && res.error) NP.toast(res.error, 'bad');
  }
  const act = (action) => runControl({ action });

  connect(
    () => `/api/stream?role=host${KEY ? `&key=${encodeURIComponent(KEY)}` : ''}`,
    (m) => {
      if (m.t === 'state') {
        S = m;
        render();
      } else if (m.t === 'sfx') SFX.play(m.name);
      else if (m.t === 'draw' && board) board.apply(m);
    },
    (ok) => $('conn').classList.toggle('off', !ok),
  );

  SFX.startMusic();
  document.addEventListener('pointerdown', () => SFX.unlock());
  NP.onSecond((s) => {
    if (S && S.phase === 'round' && !S.paused && s > 0 && s <= 5) SFX.play('tick');
  });

  function toggleSound() {
    SFX.toggle();
    controlsKey = '';
    if (S) renderBottom();
  }
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  document.addEventListener('keydown', (e) => {
    if (!S || e.target.closest('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'enter' || k === 'arrowright') {
      const c = S.canControl && S.controls.find((x) => x.kind === 'primary' && !x.disabled);
      if (c) {
        e.preventDefault();
        runControl(c);
      }
    } else if (k === 'p' && S.canControl && S.phase !== 'lobby' && S.phase !== 'finale') act({ type: 'pause', value: !S.paused });
    else if (k === 'f') toggleFullscreen();
    else if (k === 'm') toggleSound();
  });

  // ------------------------------------------------------------ chrome

  $('resume-btn').addEventListener('click', () => act({ type: 'pause', value: false }));

  function render() {
    renderTop();
    renderBottom();
    $('paused').classList.toggle('hidden', !S.paused);
    $('resume-box').classList.toggle('hidden', !S.canControl);
    const [key, factory] = route(S);
    stage.show(key, factory, S);
  }

  function renderTop() {
    let label = '';
    if (S.phase === 'lobby') label = 'Waiting for elves to join…';
    else if (S.phase === 'intro') label = '🚨 Mission briefing';
    else if (S.phase === 'finale') label = '🎉 Mission complete';
    else if (S.current) label = `Challenge ${S.roundIndex + 1} of ${S.roundCount} · ${S.current.icon} ${S.current.title}`;
    $('round-label').textContent = label;
    $('spirit-num').textContent = S.spiritMax ? `${S.spirit} / ${S.spiritMax}` : '0';
    $('spirit-fill').style.width = `${S.spiritMax ? Math.min(100, (100 * S.spirit) / S.spiritMax) : 0}%`;
  }

  function renderBottom() {
    const sk = JSON.stringify(S.players);
    if (sk !== stripKey) {
      stripKey = sk;
      $('strip').replaceChildren(...S.players.map((p) => h('span', { class: `avatar ${p.online ? '' : 'offline'} ${p.head ? 'head' : ''}`, title: p.name }, p.avatar)));
    }
    const ck = JSON.stringify([S.controls, S.canControl, SFX.enabled]);
    if (ck === controlsKey) return;
    controlsKey = ck;
    const kind = { primary: 'primary', danger: 'danger', secondary: '' };
    $('controls').replaceChildren(
      ...(S.canControl
        ? S.controls.map((c) => h('button', { class: `btn ${kind[c.kind] || ''}`, disabled: !!c.disabled, onclick: () => runControl(c) }, c.label))
        : [h('span', { class: 'viewonly' }, '👀 View-only screen (controls work on the host computer)')]),
      h('button', { class: 'iconbtn', title: 'Sound on/off (M)', onclick: toggleSound }, SFX.enabled ? '🔊' : '🔇'),
      h('button', { class: 'iconbtn', title: 'Full screen (F)', onclick: toggleFullscreen }, '⛶'),
    );
  }

  function route(s) {
    switch (s.phase) {
      case 'lobby': return ['lobby', lobbyScreen];
      case 'intro': return ['intro', introScreen];
      case 'roundIntro': return [`ri:${s.roundIndex}`, roundIntroScreen];
      case 'round': {
        const def = ROUND_SCREENS[s.current.id];
        return [`r:${s.roundIndex}:${def.key(s.round)}`, def.screen];
      }
      case 'roundResult': return [`rr:${s.roundIndex}`, resultScreen];
      case 'finale': return ['finale', finaleScreen];
      default: return ['blank', simple(() => h('div'))];
    }
  }

  // ------------------------------------------------------------ helpers

  const head = (label, deadline) => h('div', { class: 'round-head' },
    h('span', { class: 'count' }, label),
    h('span', { class: 'grow' }),
    deadline ? h('span', { class: 'timer bigtimer', 'data-deadline': deadline, 'data-main': '' }) : null);

  const who = (p) => (p ? `${p.avatar} ${p.name}` : 'Someone');

  function mission(s) {
    const steps = s.rounds.filter((r) => (s.plan.length ? s.plan.includes(r.id) : r.enabled));
    return h('div', { class: 'mission' }, steps.map((r, i) => {
      const done = s.results.some((x) => x.id === r.id);
      const now = !done && i === s.roundIndex;
      const res = s.results.find((x) => x.id === r.id);
      return h('div', { class: `step ${done ? 'done' : ''} ${now ? 'now' : ''}` },
        h('span', { class: 'ic' }, r.icon), h('b', null, r.title),
        h('small', { class: 'muted' }, res ? (res.skipped ? 'skipped' : `✨ +${res.spirit}`) : r.kind));
    }));
  }

  function countUp(el, to, ms = 1200) {
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      el.textContent = `+${Math.round(to * (1 - (1 - k) ** 3))}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ------------------------------------------------------------ lobby

  function lobbyScreen() {
    let refs;
    let qrFor = '';
    return {
      mount(root, s) {
        refs = {
          qr: h('div', { class: 'qr' }), url: h('div', { class: 'join-url' }), alt: h('div', { class: 'join-alt' }),
          grid: h('div', { class: 'elf-grid' }), count: h('span', { class: 'pill gold' }),
          chal: h('div', { class: 'chal-list' }), total: h('span', { class: 'pill' }),
        };
        root.append(h('div', { class: 'lobby' },
          h('div', { class: 'card join-card' },
            h('div', { class: 'kicker' }, 'Join the elf team'),
            h('h2', null, '📱 Scan to join'),
            refs.qr,
            h('div', { class: 'muted' }, 'or type this into your phone’s browser:'),
            refs.url, refs.alt,
            h('div', { class: 'muted', style: { fontSize: '0.85rem' } }, 'Phones must be on the same Wi-Fi as this computer.')),
          h('div', { class: 'lobby-right' },
            h('div', { class: 'lobby-hero' },
              h('h1', null, '🎄 Operation North Pole'),
              h('p', null, 'The Grinch has drained the Christmas Spirit from Santa’s sleigh. Only a team of elves working together can refill it!')),
            h('div', { class: 'card elves' }, h('h3', null, h('span', null, '🧝 Elves on duty'), refs.count), refs.grid),
            h('div', { class: 'card challenges' }, h('h3', null, h('span', null, '🗺️ Tonight’s challenges'), refs.total), refs.chal))));
        this.update(s);
      },
      update(s) {
        const url = s.joinUrls[0];
        if (url !== qrFor) {
          qrFor = url;
          try {
            refs.qr.innerHTML = QR.toSVG(url, { margin: 2 });
          } catch {
            refs.qr.replaceChildren(h('div', { class: 'muted' }, 'QR unavailable'));
          }
          refs.url.textContent = url.replace(/^http:\/\//, '').replace(/\/$/, '');
        }
        refs.alt.textContent = s.joinUrls.length > 1 ? `Not working? Try ${s.joinUrls.slice(1, 3).map((u) => u.replace(/^http:\/\//, '').replace(/\/$/, '')).join(' or ')}` : '';

        refs.count.textContent = `${s.players.length} joined`;
        if (!s.players.length) {
          refs.grid.replaceChildren(h('div', { class: 'empty-elves' }, 'No elves yet… scan the QR code to be the first! The first elf to join becomes Head Elf 👑 and can run the game from their phone.'));
        } else {
          refs.grid.replaceChildren(...s.players.map((p) => {
            const open = selectedElf === p.id && s.canControl;
            return h('div', {
              class: `elf ${p.online ? '' : 'offline'} ${s.canControl ? 'clickable' : ''}`,
              onclick: () => {
                if (!s.canControl) return;
                selectedElf = selectedElf === p.id ? null : p.id;
                this.update(S);
              },
            },
            p.head ? h('span', { class: 'crown' }, '👑') : null,
            h('span', { class: 'avatar md' }, p.avatar),
            h('div', { style: { minWidth: 0 } },
              h('div', { class: 'nm' }, p.name),
              h('div', { class: 'st' }, !p.online ? '📴 offline' : p.profiled ? '✅ ready' : '✏️ writing profile…'),
              open ? h('div', { class: 'elf-menu' },
                p.head ? null : h('button', { class: 'btn', onclick: (e) => { e.stopPropagation(); selectedElf = null; act({ type: 'headElf', pid: p.id }); } }, '👑 Head Elf'),
                h('button', { class: 'btn danger', onclick: (e) => { e.stopPropagation(); if (window.confirm(`Remove ${p.name}?`)) { selectedElf = null; act({ type: 'kick', pid: p.id }); } } }, '✕ Remove')) : null));
          }));
        }

        const on = s.rounds.filter((r) => r.enabled);
        const minutes = on.reduce((m, r) => m + r.minutes + 1, 6);
        refs.total.textContent = `${on.length} challenges · about ${minutes} min`;
        refs.chal.replaceChildren(...s.rounds.map((r) => h('button', {
          class: `chal ${r.enabled ? '' : 'off'}`,
          title: s.canControl ? 'Click to switch on/off' : r.blurb,
          onclick: () => s.canControl && act({ type: 'toggleRound', id: r.id }),
        }, h('span', { class: 'ic' }, r.icon), h('span', null, h('b', null, r.title), h('small', null, `${r.kind} · ~${r.minutes} min`)))));
      },
    };
  }

  // ------------------------------------------------------------ story screens

  const introScreen = simple((s) => {
    const n = s.players.length;
    const steps = s.plan.length;
    return h('div', { class: 'screen centered' },
      h('div', { class: 'kicker' }, '🚨 North Pole emergency 🚨'),
      h('h1', { class: 'h-title' }, 'Christmas is in danger!'),
      h('div', { class: 'card story rise' },
        h('p', null, 'The Grinch crept into Santa’s workshop and drained every last drop of ✨ Christmas Spirit from the sleigh. No spirit, no sleigh. No sleigh, no Christmas.'),
        h('p', null, `Santa is counting on his ${n === 1 ? 'one brave elf' : `${n} best elves`} to refill it across ${steps} challenge${steps === 1 ? '' : 's'}. Every challenge pours more spirit into the tank.`),
        h('p', null, h('b', { class: 'gold' }, 'There are no teams tonight. '), 'You win or lose TOGETHER, so talk, shout and help each other!')),
      mission(s));
  });

  const roundIntroScreen = simple((s) => h('div', { class: 'screen centered' },
    h('div', { class: 'kicker' }, `Challenge ${s.roundIndex + 1} of ${s.roundCount}`),
    h('div', { class: 'big-icon' }, s.current.icon),
    h('h1', { class: 'h-title' }, s.current.title),
    h('p', { class: 'h-sub' }, `${s.current.kind} · about ${s.current.minutes} minutes`),
    h('ol', { class: 'howto rise' }, s.current.howTo.map((t) => h('li', null, t)))));

  function resultScreen() {
    return {
      mount(root, s) {
        const r = s.lastResult;
        const big = h('div', { class: 'earned pop' }, '+0');
        root.append(h('div', { class: 'screen centered' },
          h('div', { class: 'kicker' }, `${r.icon} ${r.title}: complete!`),
          r.skipped ? h('h1', { class: 'h-title' }, 'Skipped') : big,
          r.skipped ? null : h('p', { class: 'h-sub' }, '✨ Christmas Spirit poured into the sleigh'),
          h('ul', { class: 'highlights' }, r.highlights.map((x) => h('li', null, '⭐ ', x))),
          mission(s)));
        if (!r.skipped) countUp(big, r.spirit);
      },
    };
  }

  const finaleScreen = simple((s) => {
    const f = s.finale;
    return h('div', { class: 'screen finale' },
      h('div', { class: 'fly emoji-font' }, '🦌🦌🦌🛷✨'),
      h('div', { class: 'tier-emoji' }, f.tier.emoji),
      h('h1', { class: 'h-title' }, f.tier.title),
      h('p', { class: 'h-sub' }, f.tier.text),
      h('div', { class: 'final-score' }, `✨ ${f.spirit} / ${f.max}`),
      h('div', { class: 'breakdown' }, f.breakdown.map((b) => h('span', { class: 'pill' }, `${b.icon} ${b.title}: ${b.skipped ? 'skipped' : b.spirit}`))),
      h('div', { class: 'awards' }, f.awards.map((a, i) => h('div', { class: 'card award', style: { animationDelay: `${0.4 + i * 0.12}s` } },
        h('span', { class: 'em' }, a.emoji),
        h('div', null, h('b', null, a.title), h('span', { class: 'who' }, who(a.player)), h('br'), h('small', null, a.desc))))));
  });

  // ------------------------------------------------------------ rounds

  function triviaScreen() {
    let answered;
    return {
      mount(root, s) {
        const r = s.round;
        const revealed = r.stage === 'reveal';
        answered = h('div', { class: 'answered-row' });
        root.append(h('div', { class: 'screen' },
          head(`Question ${r.num} of ${r.of}`, revealed ? null : r.deadline),
          revealed ? null : NP.bar(r.deadline, r.duration),
          h('div', { class: 'round-body' },
            h('h2', { class: 'question' }, r.q),
            h('div', { class: `options ${revealed ? 'revealed' : ''}` }, r.options.map((o, i) => h('div', {
              class: `option opt-${i} ${revealed && i === r.correct ? 'correct' : ''} ${revealed ? '' : 'rise'}`,
              style: { animationDelay: `${i * 0.08}s` },
            }, h('span', { class: 'letter' }, NP.TRIVIA_LETTERS[i]), h('span', null, o),
            revealed ? h('span', { class: 'count' }, `${r.counts[i]} ${r.counts[i] === 1 ? 'elf' : 'elves'}`) : null))),
            revealed
              ? h('div', { class: 'tally-line pop' }, r.total && r.right === r.total ? `🎉 All ${r.total} elves got it!` : `${r.right} of ${r.total} elves got it right`)
              : answered,
            revealed && r.fact ? h('div', { class: 'card fact rise' }, '💡 ', r.fact) : null)));
        this.update(s);
      },
      update(s) {
        const r = s.round;
        if (r.stage !== 'question') return;
        const done = s.players.filter((p) => r.answered.includes(p.id));
        answered.replaceChildren(
          h('span', { class: 'muted' }, `${r.answered.length} of ${r.active} answered`),
          ...done.map((p) => h('span', { class: 'avatar', title: p.name }, p.avatar)));
      },
    };
  }

  function emojiScreen() {
    let refs;
    return {
      mount(root, s) {
        const r = s.round;
        const done = r.stage !== 'puzzle';
        refs = { hint: h('div', { class: 'hint' }), guesses: h('div', { class: 'guesses' }) };
        root.append(h('div', { class: 'screen' },
          head(`Puzzle ${r.num} of ${r.of} · ${NP.plural(r.solved, 'cracked', 'cracked')} so far`, done ? null : r.deadline),
          done ? null : NP.bar(r.deadline, r.duration),
          h('div', { class: 'round-body', style: { justifyContent: 'center' } },
            h('div', { class: 'cat' }, h('span', { class: 'pill gold' }, r.cat)),
            h('div', { class: 'emoji-big emoji-font' }, r.emoji),
            done ? h('div', { class: 'answer-reveal' }, r.answer) : refs.hint,
            done
              ? h('div', { class: 'solved-banner' }, r.solver ? `🎉 ${who(r.solver)} cracked it!  +${r.earned}` : '⏰ Nobody got this one!')
              : refs.guesses)));
        this.update(s);
      },
      update(s) {
        const r = s.round;
        if (r.stage !== 'puzzle') return;
        refs.hint.replaceChildren(...NP.hintNodes(r.hint));
        refs.guesses.replaceChildren(...r.guesses.map((g) => h('span', { class: `guess ${g.close ? 'close' : ''}` }, `${g.avatar} ${g.text} ${g.close ? '🔥 close!' : '✗'}`)));
      },
    };
  }

  function scrambleScreen() {
    let refs;
    return {
      mount(root, s) {
        const r = s.round;
        refs = { lights: h('div', { class: 'lights' }), count: h('div', { class: 'big-count' }), help: h('div'), feed: h('ul', { class: 'feed' }) };
        root.append(h('div', { class: 'screen' },
          head('Untangle as many words as you can!', r.deadline),
          NP.bar(r.deadline, r.duration),
          refs.lights, refs.count,
          h('div', { class: 'two-col' },
            h('div', { class: 'card panel-box' }, h('h3', null, '🆘 Help wanted: shout the answer!'), refs.help),
            h('div', { class: 'card panel-box' }, h('h3', null, '✨ Just untangled'), refs.feed))));
        this.update(s);
      },
      update(s) {
        const r = s.round;
        const n = Math.min(40, r.goal);
        const lit = Math.round(Math.min(1, r.solved / r.goal) * n);
        if (refs.lights.childElementCount !== n) refs.lights.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', { class: `bulb c${i % 4}` })));
        [...refs.lights.children].forEach((b, i) => b.classList.toggle('on', i < lit));
        refs.count.replaceChildren(String(r.solved), h('small', null, ` / ${r.goal} untangled${r.solved >= r.goal ? ' 🎉' : ''}`));
        refs.help.replaceChildren(...(r.help.length
          ? r.help.map((x) => h('div', { class: 'help-item' }, h('span', { class: 'avatar' }, x.avatar), h('b', null, x.name), h('span', { class: 'letters' }, x.letters), x.hint ? h('span', { class: 'pill' }, `starts with ${x.hint}`) : null))
          : [h('p', { class: 'muted' }, 'Nobody’s stuck… yet! Tap 🆘 on your phone to put your word up here.')]));
        refs.feed.replaceChildren(...r.feed.map((f) => h('li', null, h('span', { class: 'avatar' }, f.avatar), h('b', null, f.name), h('span', { class: 'muted' }, 'untangled'), h('b', { class: 'gold' }, f.word))));
      },
    };
  }

  function panelScreen() {
    let refs = null;
    return {
      mount(root, s) {
        const r = s.round;
        if (r.stage === 'warmup') {
          root.append(h('div', { class: 'screen centered' },
            h('div', { class: 'kicker' }, '🚀 Launch sequence'),
            h('div', { class: 'warmup-msg' }, 'Look at your controls! Instructions start in…'),
            h('div', { class: 'warmup-count timer', 'data-deadline': r.deadline, 'data-main': '' }),
            h('p', { class: 'h-sub' }, '📣 Read your instruction OUT LOUD · 👂 Listen for the names of YOUR controls')));
          return;
        }
        refs = { fill: h('div', { class: 'fill' }), sleigh: h('div', { class: 'sleigh' }, '🛷'), goal: h('div', { class: 'goal' }), count: h('div', { class: 'big-count' }), feed: h('ul', { class: 'feed' }), stats: h('p', { class: 'h-sub center' }) };
        root.append(h('div', { class: 'screen' },
          head('📣 SHOUT YOUR INSTRUCTIONS! 👂 LISTEN FOR YOUR CONTROLS!', r.deadline),
          NP.bar(r.deadline, r.duration),
          h('div', { class: 'gauge' }, refs.fill, refs.sleigh, refs.goal),
          refs.count, refs.stats,
          h('div', { class: 'card panel-box', style: { flex: 1 } }, h('h3', null, '📡 Control room log'), refs.feed)));
        this.update(s);
      },
      update(s) {
        if (!refs) return;
        const r = s.round;
        const pct = Math.min(100, (100 * r.done) / r.goal);
        refs.fill.style.width = `${pct}%`;
        refs.sleigh.style.left = `clamp(2rem, ${pct}%, calc(100% - 2rem))`;
        refs.goal.textContent = r.done >= r.goal ? '🎉 GOAL!' : `🎯 ${r.goal}`;
        refs.count.replaceChildren(String(r.done), h('small', null, ` / ${r.goal} instructions done`));
        refs.stats.textContent = r.failed ? `${r.failed} missed in the chaos` : 'No misses yet!';
        refs.feed.replaceChildren(...r.feed.map((f) => h('li', { class: f.ok ? '' : 'bad' },
          f.ok ? '✅' : '❌', h('span', null, f.text),
          h('span', { class: 'muted' }, f.ok ? (f.name ? `· ${f.avatar} ${f.name}` : '') : '· too slow!'))));
      },
    };
  }

  function wishesScreen() {
    let refs = null;
    return {
      mount(root, s) {
        const r = s.round;
        if (r.stage === 'skipped') {
          root.append(h('div', { class: 'screen centered' }, h('div', { class: 'big-icon' }, '🔮'), h('h1', { class: 'h-title' }, 'Skipping this one'), h('p', { class: 'h-sub' }, 'Not enough elves filled in their North Pole Profile.')));
          return;
        }
        const reveal = r.stage === 'reveal';
        refs = { voted: h('span', { class: 'muted' }), suspects: h('div', { class: 'suspects' }) };
        root.append(h('div', { class: 'screen' },
          head(`Secret wish ${r.num} of ${r.of}`, reveal ? null : r.deadline),
          reveal ? null : NP.bar(r.deadline, r.duration),
          h('div', { class: 'round-body', style: { justifyContent: 'center' } },
            h('div', { class: 'kicker center' }, reveal ? 'It was…' : 'Who wrote this? Vote on your phone!'),
            h('div', { class: 'wish-card pop' }, h('div', { class: 'prompt' }, r.prompt), h('div', { class: 'answer' }, `“${r.answer}”`)),
            reveal
              ? h('div', { class: 'storytime' }, `${who(r.author)}!  `, h('span', { class: 'muted' }, `${r.right} of ${r.total} guessed right · 🎤 Story time?`))
              : h('div', { class: 'center' }, refs.voted),
            refs.suspects)));
        this.update(s);
      },
      update(s) {
        if (!refs) return;
        const r = s.round;
        if (r.stage === 'vote') {
          refs.voted.textContent = `${r.voted} of ${r.eligible} votes in. The author is keeping a straight face… 🤫`;
          refs.suspects.replaceChildren(...r.suspects.map((p) => h('div', { class: 'suspect' }, h('span', { class: 'avatar lg' }, p.avatar), h('span', { class: 'nm' }, p.name))));
        } else {
          refs.suspects.replaceChildren(...r.tally.map((t) => h('div', { class: `suspect ${t.isAuthor ? 'author' : ''}` },
            h('span', { class: 'avatar lg' }, t.avatar), h('span', { class: 'nm' }, t.name),
            h('div', { class: 'voters' }, t.voters.map((v) => h('span', { title: v.name }, v.avatar))))));
        }
      },
    };
  }

  function performScreen() {
    let refs = null;
    let myBoard = null;
    return {
      mount(root, s) {
        const r = s.round;
        const P = r.performer || { name: '?', avatar: '❔' };
        const mi = r.modeInfo;
        const performer = h('div', { class: 'performer' }, h('span', { class: 'avatar' }, P.avatar), h('span', { class: 'who' }, P.name));
        if (r.stage === 'ready') {
          root.append(h('div', { class: 'screen centered' },
            h('div', { class: 'kicker' }, `Performer ${r.turn} of ${r.of}`),
            performer,
            h('span', { class: 'pill gold mode-badge' }, `${mi.icon} ${mi.label}`),
            h('div', { class: 'mode-icon' }, mi.icon),
            h('p', { class: 'h-sub' }, r.performerOnline ? `Come up to the front, ${P.name}! Tap START on your phone when you’re ready.` : `${P.name} seems to be offline… skipping shortly.`),
            h('p', { class: 'muted' }, `Rule: ${mi.rule}`)));
          return;
        }
        if (r.stage === 'turnEnd') {
          root.append(h('div', { class: 'screen centered' },
            h('div', { class: 'kicker' }, '⏰ Time!'),
            performer,
            h('div', { class: 'earned pop' }, String(r.got)),
            h('p', { class: 'h-sub' }, `${r.got === 1 ? 'prompt' : 'prompts'} guessed! 👏`),
            r.upNext ? h('p', { class: 'muted' }, `Up next: ${who(r.upNext)} · ${r.upNext.modeInfo.icon} ${r.upNext.modeInfo.label}`) : null));
          return;
        }
        refs = { got: h('div', { class: 'got-count' }), total: h('span', { class: 'pill' }) };
        let body;
        if (r.mode === 'draw') {
          const canvas = h('canvas', { class: 'board' });
          myBoard = new NP.DrawBoard(canvas);
          board = myBoard;
          body = h('div', { class: 'board-wrap' }, canvas);
        } else {
          body = h('div', { class: 'round-body', style: { justifyContent: 'center' } },
            h('div', { class: 'mode-icon' }, mi.icon),
            h('p', { class: 'h-sub center' }, `${mi.rule} Everyone else: shout out your guesses!`));
        }
        root.append(h('div', { class: 'screen' },
          h('div', { class: 'round-head' }, performer, h('span', { class: 'pill gold mode-badge' }, `${mi.icon} ${mi.verb}`), h('span', { class: 'grow' }), refs.total,
            h('span', { class: 'timer bigtimer', 'data-deadline': r.deadline, 'data-main': '' })),
          NP.bar(r.deadline, r.duration),
          body, refs.got));
        this.update(s);
      },
      update(s) {
        if (!refs) return;
        const r = s.round;
        refs.got.textContent = `✅ ${r.got} guessed  ·  ⏭ ${r.skipped} skipped`;
        refs.total.textContent = `Team total: ${r.total} / ${r.goal}`;
      },
      destroy() {
        if (myBoard) {
          myBoard.destroy();
          if (board === myBoard) board = null;
        }
      },
    };
  }

  function lineupScreen() {
    let refs;
    return {
      mount(root, s) {
        const r = s.round;
        const solved = r.stage === 'solved';
        const failed = r.stage === 'failed';
        refs = { line: h('div', { class: 'team-line' }), attempts: h('div', { class: 'attempt-row' }), last: h('p', { class: 'h-sub center' }) };
        root.append(h('div', { class: `screen ${solved ? 'solved' : ''}` },
          head(solved ? '🎉 Harnessed!' : failed ? '⏰ Out of time' : `🔎 ${r.clueCount} secret clue cards are spread across your phones`, r.stage === 'solving' ? r.deadline : null),
          r.stage === 'solving' ? NP.bar(r.deadline, r.duration) : null,
          h('div', { class: 'round-body', style: { justifyContent: 'center' } },
            h('div', { class: 'kicker center' }, solved ? 'The sleigh is ready to fly!' : failed ? 'Santa sorted them out himself. Here’s the right order:' : 'Position 1 is the FRONT · “ahead of” means closer to the front'),
            h('div', { style: { display: 'flex', gap: '1rem', alignItems: 'center', justifyContent: 'center' } },
              h('div', { class: 'front-tag' }, 'FRONT'), refs.line, h('div', { class: 'sleigh-end emoji-font' }, '🛷')),
            refs.last, refs.attempts)));
        this.update(s);
      },
      update(s) {
        const r = s.round;
        const solved = r.stage === 'solved';
        if (r.stage === 'solving') NP.setDeadline(r.deadline, r.duration);
        refs.line.replaceChildren(...r.order.map((ri, i) => {
          const d = r.reindeer[ri];
          return h('div', { class: `deer ${solved ? 'right' : ''}`, style: { borderColor: solved ? '' : d.color } },
            h('span', { class: 'pos' }, String(i + 1)), h('div', { class: 'ic emoji-font' }, '🦌'), h('div', { class: 'badge' }, d.badge), h('div', { class: 'nm' }, d.name));
        }));
        refs.attempts.replaceChildren(...r.attempts.map((c, i) => h('span', { class: `pill ${c === 9 ? 'green' : 'red'}` }, `Attempt ${i + 1}: ${c}/9 in place`)));
        refs.last.textContent = r.stage !== 'solving' ? '' : r.lastMove ? `Last move by ${who(r.lastMove)}` : 'Read your clues out loud, then swap reindeer on your phones!';
      },
    };
  }

  const ROUND_SCREENS = {
    trivia: { key: (r) => `${r.num}:${r.stage}`, screen: triviaScreen },
    emoji: { key: (r) => `${r.num}:${r.stage === 'puzzle' ? 'p' : 'd'}`, screen: emojiScreen },
    scramble: { key: () => 'play', screen: scrambleScreen },
    panel: { key: (r) => r.stage, screen: panelScreen },
    wishes: { key: (r) => `${r.num || 0}:${r.stage}`, screen: wishesScreen },
    perform: { key: (r) => `${r.turn}:${r.stage}`, screen: performScreen },
    lineup: { key: (r) => r.stage, screen: lineupScreen },
  };
})();
