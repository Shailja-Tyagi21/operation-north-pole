/* Phone client: every elf's personal controller. */
(function () {
  'use strict';

  const { h, post, connect, Stage, simple } = NP;
  const AVATARS = ['🎅', '🤶', '🧝', '⛄', '🦌', '🐧', '🎄', '🍪', '🎁', '⭐', '🔔', '❄️', '🧦', '🍭', '🦊', '🐻', '🦉', '🍩', '🥕', '🕯️', '🧸', '🎀', '🐿️', '☕'];
  const $ = (id) => document.getElementById(id);
  const stage = new Stage($('screen'));
  let pid = localStorage.getItem('np_pid') || '';
  let S = null;
  let viewerBoard = null;
  let editingProfile = false;
  let ctrlKey = '';

  NP.snow($('snow'), 26);

  const send = (action) => post('/api/action', { pid, action });

  const stream = connect(
    () => `/api/stream?role=player&pid=${encodeURIComponent(pid)}`,
    (m) => {
      if (m.t === 'state') {
        if (m.unknown) {
          if (pid) {
            pid = '';
            localStorage.removeItem('np_pid');
          }
          S = null;
          showJoin();
          return;
        }
        S = m;
        render();
      } else if (m.t === 'draw' && viewerBoard) viewerBoard.apply(m);
    },
    (ok) => $('dot').classList.toggle('off', !ok),
  );

  // ------------------------------------------------------------ chrome

  function showJoin() {
    $('me').replaceChildren(h('span', null, '🎄 Operation North Pole'));
    $('sp').textContent = '';
    $('ctrlbar').classList.add('hidden');
    $('paused').classList.add('hidden');
    ctrlKey = '';
    stage.show('join', joinScreen, null);
  }

  $('resume-btn').addEventListener('click', () => runControl({ action: { type: 'pause', value: false } }));

  function render() {
    $('me').replaceChildren(h('span', { class: 'avatar' }, S.me.avatar), h('span', null, S.me.name + (S.me.head ? ' 👑' : '')));
    $('sp').textContent = S.phase === 'lobby' ? '' : `✨ ${S.spirit}`;
    $('paused').classList.toggle('hidden', !S.paused);
    $('resume-btn').classList.toggle('hidden', !S.me.head);
    renderCtrlbar();
    const [key, factory] = route(S);
    stage.show(key, factory, S);
  }

  function renderCtrlbar() {
    const bar = $('ctrlbar');
    const list = S.me.head && S.controls ? S.controls : [];
    bar.classList.toggle('hidden', !list.length);
    const key = JSON.stringify(list);
    if (key === ctrlKey) return;
    ctrlKey = key;
    const kind = { primary: 'primary', danger: 'danger', secondary: '' };
    bar.replaceChildren(
      h('span', { class: 'lbl' }, '👑 HEAD ELF'),
      h('div', { class: 'btns' }, list.map((c) => h('button', { class: `btn ${kind[c.kind] || ''}`, disabled: !!c.disabled, onclick: () => runControl(c) }, c.label))));
  }

  async function runControl(c) {
    if (c.confirm && !window.confirm(c.confirm)) return;
    const res = await send({ type: 'host', action: c.action });
    if (!res.ok && res.error) NP.toast(res.error, 'bad');
  }

  function route(s) {
    if (s.phase === 'lobby' && (!s.me.profile.done || editingProfile)) return ['profile', profileScreen];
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

  const timerRow = (r, label) => h('div', { class: 'ptimer' },
    label ? h('span', { class: 'pill' }, label) : null,
    NP.bar(r.deadline, r.duration),
    NP.timer(r.deadline));

  const hero = (big, title, text, kicker) => h('div', { class: 'hero' },
    kicker ? h('div', { class: 'kicker' }, kicker) : null,
    h('div', { class: 'big' }, big),
    title ? h('h1', null, title) : null,
    text ? h('p', { class: 'muted' }, text) : null);

  const stack = (...kids) => h('div', { style: { display: 'grid', gap: '1rem' } }, ...kids);

  // ------------------------------------------------------------ joining

  function joinScreen() {
    return {
      mount(root) {
        let avatar = localStorage.getItem('np_avatar');
        if (!AVATARS.includes(avatar)) avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
        const name = h('input', { class: 'input', maxlength: 18, placeholder: 'e.g. Priya', value: localStorage.getItem('np_name') || '', autocomplete: 'nickname', enterkeyhint: 'go' });
        const grid = h('div', { class: 'avatars' }, AVATARS.map((a) => h('button', {
          type: 'button', class: a === avatar ? 'sel' : '',
          onclick: () => {
            avatar = a;
            [...grid.children].forEach((b) => b.classList.toggle('sel', b.textContent === a));
          },
        }, a)));
        const btn = h('button', { class: 'btn primary big block', type: 'submit' }, 'Join the elf team 🎄');
        const form = h('form', {
          class: 'card', style: { display: 'grid', gap: '1rem' },
          onsubmit: async (e) => {
            e.preventDefault();
            if (!name.value.trim()) {
              NP.toast('Please type your name 🙂', 'bad');
              name.focus();
              return;
            }
            btn.disabled = true;
            const res = await post('/api/join', { pid, name: name.value, avatar });
            btn.disabled = false;
            if (!res.ok) {
              NP.toast(res.error === 'network' ? 'Can’t reach the game. Same Wi-Fi?' : res.error || 'Could not join', 'bad');
              return;
            }
            pid = res.pid;
            localStorage.setItem('np_pid', pid);
            localStorage.setItem('np_name', name.value.trim());
            localStorage.setItem('np_avatar', avatar);
            name.blur();
            stream.reopen();
          },
        },
        h('div', { class: 'field' }, h('label', null, 'Your name'), name),
        h('div', { class: 'field' }, h('label', null, 'Pick your elf avatar'), grid),
        btn);
        root.append(hero('🎅🎄🦌', 'Operation North Pole', 'The Grinch stole Christmas Spirit. Join the team and help get it back!'), form);
      },
    };
  }

  function profileScreen() {
    return {
      mount(root, s) {
        const prompts = s.me.profile.prompts;
        const inputs = prompts.map((p) => h('input', { class: 'input', maxlength: 80, placeholder: 'Type your answer…', value: s.me.profile.answers[p.id] || '', enterkeyhint: 'next' }));
        const save = async (skip) => {
          const answers = Object.fromEntries(prompts.map((p, i) => [p.id, inputs[i].value]));
          if (!skip && !Object.values(answers).some((v) => v.trim())) {
            NP.toast('Write at least one answer, or skip 🙂', 'bad');
            return;
          }
          const res = await send({ type: 'profile', answers, skip });
          if (res.ok) {
            editingProfile = false;
            if (S) render();
          }
        };
        root.append(
          hero('📝', 'Your North Pole Profile', 'Answer these two questions. Later, the team will try to guess which answers are yours! Short and funny works best.'),
          h('form', { class: 'card', style: { display: 'grid', gap: '1rem' }, onsubmit: (e) => { e.preventDefault(); save(false); } },
            prompts.map((p, i) => h('div', { class: 'field' }, h('label', null, p.text), inputs[i])),
            h('button', { class: 'btn primary big block', type: 'submit' }, 'Save my answers ✅')),
          h('button', { class: 'btn ghost block', onclick: () => save(true) }, s.me.profile.done ? 'Cancel' : 'Skip for now'));
      },
    };
  }

  const lobbyScreen = simple((s) => {
    const answered = s.me.profile.prompts.filter((p) => s.me.profile.answers[p.id]);
    return stack(
      hero(s.me.avatar, `You’re in, ${s.me.name}!`, s.me.head
        ? '👑 You’re the Head Elf! When everyone has joined, start the game from the bar at the bottom.'
        : 'Waiting for the Head Elf to start the game… keep an eye on the big screen 📺'),
      h('div', { class: 'card' },
        h('h2', null, `🧝 The team (${s.team.length})`),
        h('div', { class: 'team-list', style: { marginTop: '0.6rem' } }, s.team.map((p) => h('span', { class: `chip ${p.online ? '' : 'offline'}` }, h('span', { class: 'avatar' }, p.avatar), p.name, p.head ? ' 👑' : '')))),
      h('div', { class: 'card', style: { display: 'grid', gap: '0.5rem' } },
        h('h2', null, '📝 Your profile'),
        answered.length
          ? answered.map((p) => h('p', null, h('span', { class: 'muted' }, p.text), ' ', h('b', null, s.me.profile.answers[p.id])))
          : h('p', { class: 'muted' }, 'You skipped this. Add answers so the team can guess them later!'),
        h('button', { class: 'btn block', onclick: () => { editingProfile = true; render(); } }, answered.length ? '✏️ Edit my answers' : '✏️ Add answers')),
      h('p', { class: 'look' }, 'Tip: turn your brightness up and keep this page open. 🔆'));
  });

  const introScreen = simple(() => hero('📺', 'Eyes on the big screen!', 'The Grinch drained the Christmas Spirit from Santa’s sleigh. Let’s refill it together!', '🚨 Mission briefing'));

  const roundIntroScreen = simple((s) => stack(
    hero(s.current.icon, s.current.title, s.current.kind, `Challenge ${s.roundIndex + 1} of ${s.roundCount}`),
    h('ol', { class: 'howto' }, s.current.howTo.map((t) => h('li', null, t))),
    h('p', { class: 'look' }, 'Get ready… 📺')));

  const resultScreen = simple((s) => {
    const r = s.lastResult;
    return stack(
      h('div', { class: 'hero' },
        h('div', { class: 'kicker' }, `${r.icon} ${r.title}`),
        r.skipped ? h('h1', null, 'Skipped') : h('div', { class: 'p-earned pop' }, `+${r.spirit}`),
        r.skipped ? null : h('p', { class: 'muted' }, '✨ Christmas Spirit added to the sleigh')),
      h('div', { class: 'card' }, h('ul', { class: 'highlights', style: { fontSize: '1.05rem' } }, r.highlights.map((x) => h('li', null, '⭐ ', x)))),
      h('p', { class: 'look' }, `Sleigh tank: ✨ ${s.spirit} / ${s.spiritMax}`));
  });

  const finaleScreen = simple((s) => {
    const f = s.finale;
    return stack(
      hero(f.tier.emoji, f.tier.title, f.tier.text, 'Mission complete'),
      h('div', { class: 'p-earned' }, `✨ ${f.spirit}`),
      h('p', { class: 'center muted' }, `out of ${f.max} Christmas Spirit (${f.percent}%)`),
      h('h2', { class: 'center' }, f.mine.length > 1 ? 'Your awards' : 'Your award'),
      f.mine.map((a) => h('div', { class: 'p-award' }, h('span', { class: 'em' }, a.emoji), h('div', null, h('b', null, a.title), h('br'), h('small', { class: 'muted' }, a.desc)))),
      h('p', { class: 'look' }, 'Merry Christmas, elf! 🎄 Look at the big screen for everyone’s awards.'));
  });

  // ------------------------------------------------------------ trivia

  function triviaScreen() {
    return {
      mount(root, s) {
        const r = s.round;
        const revealed = r.stage === 'reveal';
        this.opts = h('div', { class: `p-options ${revealed ? 'revealed' : ''}` }, r.options.map((o, i) => h('button', {
          class: `p-option opt-${i} ${revealed && i === r.correct ? 'correct' : ''}`,
          disabled: revealed,
          onclick: () => this.choose(i),
        }, h('span', { class: 'letter' }, NP.TRIVIA_LETTERS[i]), h('span', null, o))));
        let footer;
        if (revealed) {
          const ok = r.mine === r.correct;
          footer = h('div', { class: `verdict ${ok ? 'ok' : 'bad'}` },
            r.mine == null ? '⏰ No answer this time' : ok ? '🎉 Correct!' : '❌ Not this time',
            h('div', { class: 'muted', style: { fontSize: '1rem', marginTop: '0.3rem' } }, `${r.right} of ${r.total} elves got it`));
        } else footer = h('p', { class: 'look' }, 'You can change your answer until time runs out.');
        root.append(
          revealed ? h('div', { class: 'center' }, h('span', { class: 'pill' }, `Question ${r.num} of ${r.of}`)) : timerRow(r, `Q${r.num}/${r.of}`),
          h('div', { class: 'p-question' }, r.q),
          this.opts, footer);
        this.mine = r.mine;
        this.paint();
      },
      choose(i) {
        this.mine = i;
        this.pending = i;
        this.paint();
        NP.buzz(15);
        send({ type: 'answer', choice: i });
      },
      paint() {
        [...this.opts.children].forEach((b, i) => b.classList.toggle('sel', i === this.mine));
        this.opts.classList.toggle('chosen', this.mine != null);
      },
      update(s) {
        if (this.pending == null || s.round.mine === this.pending) {
          this.mine = s.round.mine;
          this.pending = null;
        }
        this.paint();
      },
    };
  }

  // ------------------------------------------------------------ emoji

  function emojiScreen() {
    return {
      mount(root, s) {
        const r = s.round;
        if (r.stage !== 'puzzle') {
          root.append(stack(
            h('div', { class: 'p-emoji emoji-font' }, r.emoji),
            h('h2', { class: 'center' }, r.answer),
            h('p', { class: 'verdict ok' }, r.solver ? `🎉 ${r.solver.avatar} ${r.solver.name} cracked it!` : '⏰ Time’s up!')));
          return;
        }
        this.hint = h('div', { class: 'hint' });
        this.input = h('input', { class: 'input', placeholder: 'Type your guess…', maxlength: 60, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'send' });
        this.fb = h('div', { class: 'look' }, 'Guess as many times as you like. Small typos are OK!');
        root.append(
          timerRow(r, `${r.num}/${r.of}`),
          h('div', { class: 'center' }, h('span', { class: 'pill gold' }, r.cat)),
          h('div', { class: 'p-emoji emoji-font' }, r.emoji),
          this.hint,
          h('form', { class: 'guess-row', onsubmit: (e) => { e.preventDefault(); this.guess(); } }, this.input, h('button', { class: 'btn primary', type: 'submit' }, 'Guess')),
          this.fb);
        this.update(s);
      },
      async guess() {
        const text = this.input.value.trim();
        if (!text) return;
        this.input.value = '';
        const res = await send({ type: 'guess', text });
        if (res.result === 'correct') NP.buzz([30, 40, 30]);
        else if (res.result === 'close') this.feedback('🔥 So close! Check the spelling');
        else if (res.result === 'wrong') this.feedback(`❌ “${text}” isn’t it`);
      },
      feedback(text) {
        this.fb.textContent = text;
        this.fb.classList.remove('shake');
        void this.fb.offsetWidth;
        this.fb.classList.add('shake');
        NP.buzz(50);
      },
      update(s) {
        if (this.hint && s.round.stage === 'puzzle') this.hint.replaceChildren(...NP.hintNodes(s.round.hint));
      },
    };
  }

  // ------------------------------------------------------------ scramble

  function scrambleScreen() {
    return {
      mount(root, s) {
        const r = s.round;
        if (!r.letters) {
          root.append(h('p', { class: 'look' }, 'Fetching your tangled word…'));
          return;
        }
        this.letters = r.letters;
        this.seq = r.seq;
        this.locked = [];
        this.picked = [];
        this.slots = h('div', { class: 'slots' });
        this.tiles = h('div', { class: 'tiles' }, r.letters.map((ch, i) => h('button', { class: 'tile', onclick: () => this.tap(i) }, ch)));
        this.status = h('div', { class: 'look' }, 'Tap the letters in the right order.');
        this.team = h('div', { class: 'team-progress' });
        this.helpBtn = h('button', { class: 'btn', onclick: () => send({ type: 'help' }) }, '🆘 Help');
        root.append(
          timerRow(r),
          this.team,
          h('div', { class: 'card', style: { display: 'grid', gap: '1rem' } },
            h('div', { class: 'center muted' }, `Untangle this Christmas word · ${r.letters.length} letters`),
            this.slots, this.tiles),
          h('div', { class: 'tool-row' },
            h('button', { class: 'btn', onclick: () => this.undo() }, '⌫ Undo'),
            h('button', { class: 'btn', onclick: () => send({ type: 'hint' }) }, '💡 Hint'),
            this.helpBtn,
            h('button', { class: 'btn', onclick: () => send({ type: 'skip' }) }, '⏭ New')),
          this.status);
        this.paint();
        this.update(s);
      },
      used(i) { return this.picked.includes(i) || this.locked.includes(i); },
      tap(i) {
        if (this.used(i) || this.checking) return;
        this.picked.push(i);
        NP.buzz(8);
        this.paint();
        if (this.locked.length + this.picked.length === this.letters.length) this.check();
      },
      undo() {
        this.picked.pop();
        this.paint();
      },
      async check() {
        this.checking = true;
        const text = [...this.locked, ...this.picked].map((i) => this.letters[i]).join('');
        const res = await send({ type: 'answer', seq: this.seq, text });
        this.checking = false;
        if (res.result === 'correct') {
          NP.buzz([20, 30, 20]);
          NP.toast(`✨ ${res.word}! Lights untangled`, 'ok');
        } else if (res.result === 'anagram') this.fail('That’s a real word, but not the Christmas one!');
        else if (res.result === 'wrong') this.fail('Not quite. Try again!');
      },
      fail(msg) {
        this.status.textContent = msg;
        this.slots.classList.remove('shake');
        void this.slots.offsetWidth;
        this.slots.classList.add('shake');
        NP.buzz(80);
        setTimeout(() => {
          this.picked = [];
          this.paint();
        }, 450);
      },
      paint() {
        const order = [...this.locked, ...this.picked];
        this.slots.replaceChildren(...this.letters.map((_, k) => {
          const i = order[k];
          const isLocked = k < this.locked.length;
          return h('span', {
            class: `slot ${i == null ? '' : isLocked ? 'locked' : 'filled'}`,
            onclick: () => {
              if (i == null || isLocked) return;
              this.picked.splice(k - this.locked.length);
              this.paint();
            },
          }, i == null ? '' : this.letters[i]);
        }));
        [...this.tiles.children].forEach((t, i) => t.classList.toggle('used', this.used(i)));
      },
      update(s) {
        const r = s.round;
        if (!this.letters || r.seq !== this.seq) return;
        if (r.hint.length !== this.locked.length) {
          this.locked = [];
          for (const ch of r.hint) {
            const idx = this.letters.findIndex((c, i) => c === ch && !this.locked.includes(i));
            if (idx >= 0) this.locked.push(idx);
          }
          this.picked = this.picked.filter((i) => !this.locked.includes(i));
          this.paint();
        }
        this.helpBtn.classList.toggle('on', !!r.help);
        this.helpBtn.textContent = r.help ? '🆘 On screen' : '🆘 Help';
        this.team.replaceChildren(h('span', null, `💡 Team: ${r.solved} / ${r.goal}`), h('span', { class: 'gold' }, `You: ${r.mine}`));
      },
    };
  }

  // ------------------------------------------------------------ launch control

  function panelScreen() {
    return {
      mount(root, s) {
        const r = s.round;
        this.ctls = new Map();
        this.pending = new Map();
        this.insKey = '';
        this.ins = h('div', { class: 'instruction wait' });
        this.team = h('div', { class: 'team-progress' });
        this.grid = h('div', { class: 'ctl-grid' });
        root.append(
          timerRow(r),
          this.ins,
          this.team,
          h('div', { class: 'center muted', style: { fontSize: '0.85rem', fontWeight: 800, letterSpacing: '0.08em' } }, '👇 YOUR CONTROLS: LISTEN FOR THESE NAMES 👂'),
          this.grid);
        this.update(s);
      },
      operate(c, action, value) {
        if (action.type === 'set') this.pending.set(c.id, { value, until: performance.now() + 1200 });
        NP.buzz(12);
        send(action);
      },
      addControl(c) {
        const ui = { value: c.value };
        let body;
        if (c.type === 'button') {
          body = h('button', {
            class: 'push',
            onclick: () => {
              body.classList.add('hit');
              setTimeout(() => body.classList.remove('hit'), 150);
              this.operate(c, { type: 'press', id: c.id });
            },
          }, 'PUSH');
          ui.set = () => {};
        } else if (c.type === 'toggle') {
          const label = h('div', { class: 'switch-label' });
          const sw = h('button', { class: 'switch', onclick: () => { ui.set(!ui.value, true); this.operate(c, { type: 'set', id: c.id, value: ui.value }, ui.value); } });
          body = h('div', { style: { display: 'grid', gap: '0.3rem', justifyItems: 'center' } }, sw, label);
          ui.set = (v) => {
            ui.value = v;
            sw.classList.toggle('on', !!v);
            label.textContent = v ? 'ON' : 'OFF';
          };
        } else {
          const values = c.type === 'dial' ? [1, 2, 3, 4, 5] : c.options;
          const seg = h('div', { class: `seg ${c.type === 'mode' ? 'words' : ''}` }, values.map((v) => h('button', {
            onclick: () => { ui.set(v); this.operate(c, { type: 'set', id: c.id, value: v }, v); },
          }, String(v).toUpperCase())));
          body = seg;
          ui.set = (v) => {
            ui.value = v;
            [...seg.children].forEach((b, i) => b.classList.toggle('sel', values[i] === v));
          };
        }
        ui.set(c.value);
        this.grid.append(h('div', { class: 'ctl' }, h('div', { class: 'nm' }, c.name), body));
        this.ctls.set(c.id, ui);
      },
      update(s) {
        const r = s.round;
        for (const c of r.controls) {
          if (!this.ctls.has(c.id)) this.addControl(c);
          const p = this.pending.get(c.id);
          if (p && performance.now() < p.until && c.value !== p.value) continue;
          this.pending.delete(c.id);
          this.ctls.get(c.id).set(c.value);
        }
        this.team.replaceChildren(h('span', null, `🚀 Team: ${r.done} / ${r.goal}`), h('span', { class: 'gold' }, r.stage === 'warmup' ? 'Warm-up' : 'GO GO GO!'));
        this.renderInstruction(r);
      },
      renderInstruction(r) {
        const flash = r.flash && r.flash.until > NP.now() ? r.flash.kind : null;
        let key;
        if (r.stage === 'warmup') key = 'warmup';
        else if (r.instruction) key = `i${r.instruction.id}`;
        else if (flash) key = `f${flash}${r.flash.until}`;
        else key = 'wait';
        if (key === this.insKey) return;
        this.insKey = key;
        clearTimeout(this.flashTimer);
        if (key === 'warmup') {
          this.ins.className = 'instruction wait';
          this.ins.replaceChildren(h('div', { class: 'say' }, 'Warm-up'), h('div', { class: 'text' }, 'Try out your controls! Instructions start in ', NP.timer(r.deadline), 's'));
        } else if (r.instruction) {
          this.ins.className = 'instruction pop';
          this.ins.replaceChildren(
            h('div', { class: 'say' }, '📣 Shout this out loud!'),
            h('div', { class: 'text' }, r.instruction.text),
            NP.bar(r.instruction.expiresAt, r.instruction.dur));
          NP.buzz(25);
        } else if (flash) {
          this.ins.className = `instruction ${flash}`;
          this.ins.replaceChildren(h('div', { class: 'text' }, flash === 'done' ? '✅ Done! Great teamwork!' : '❌ Too slow! Next one…'));
          NP.buzz(flash === 'done' ? [20, 40, 20] : 120);
          this.flashTimer = setTimeout(() => { if (S && S.round) this.renderInstruction(S.round); }, r.flash.until - NP.now() + 20);
        } else {
          this.ins.className = 'instruction wait';
          this.ins.replaceChildren(h('div', { class: 'text' }, 'Stand by for your next instruction…'));
        }
      },
      destroy() { clearTimeout(this.flashTimer); },
    };
  }

  // ------------------------------------------------------------ who wished

  function wishesScreen() {
    return {
      mount(root, s) {
        const r = s.round;
        if (r.stage === 'skipped') {
          root.append(hero('🔮', 'Skipping this one', 'Not enough North Pole Profiles were filled in.'));
          return;
        }
        const card = h('div', { class: 'p-wish' }, h('div', { class: 'prompt' }, r.prompt), h('div', { class: 'answer' }, `“${r.answer}”`));
        if (r.stage === 'reveal') {
          const right = r.mine === r.author.id;
          let verdict;
          if (r.isAuthor) verdict = h('p', { class: 'verdict ok' }, `🎤 ${r.right} of ${r.total} guessed you! Story time?`);
          else verdict = h('p', { class: `verdict ${right ? 'ok' : 'bad'}` }, r.mine ? (right ? '🎉 You guessed right!' : '❌ Not this time!') : '⏰ You didn’t vote');
          root.append(h('div', { class: 'center' }, h('span', { class: 'pill' }, `Wish ${r.num} of ${r.of}`)), card, hero(r.author.avatar, `It was ${r.author.name}!`), verdict);
          return;
        }
        root.append(timerRow(r, `${r.num}/${r.of}`), card);
        if (r.isAuthor) {
          root.append(hero('🤫', 'This one is yours!', 'Keep a straight face while everyone guesses…'));
          return;
        }
        this.grid = h('div', { class: 'vote-grid' }, r.options.map((p) => h('button', { class: 'vote', 'data-id': p.id, onclick: () => this.vote(p.id) }, h('span', { class: 'avatar' }, p.avatar), h('span', null, p.name))));
        root.append(h('div', { class: 'center muted' }, 'Who wrote this? Tap to vote (you can change it).'), this.grid);
        this.update(s);
      },
      vote(id) {
        this.mine = id;
        this.pending = id;
        this.paint();
        NP.buzz(15);
        send({ type: 'vote', target: id });
      },
      paint() {
        if (this.grid) [...this.grid.children].forEach((b) => b.classList.toggle('sel', b.dataset.id === this.mine));
      },
      update(s) {
        if (!this.grid) return;
        if (this.pending == null || s.round.mine === this.pending) {
          this.mine = s.round.mine;
          this.pending = null;
        }
        this.paint();
      },
    };
  }

  // ------------------------------------------------------------ reindeer games

  function performScreen() {
    return {
      mount(root, s) {
        const r = s.round;
        const P = r.performer || { name: '?', avatar: '❔' };
        const mi = r.modeInfo;
        this.progress = h('div', { class: 'team-progress' });
        if (r.isPerformer && r.stage === 'ready') {
          root.append(
            hero(mi.icon, mi.label, mi.rule, 'You’re up!'),
            h('div', { class: 'card', style: { display: 'grid', gap: '0.5rem' } },
              h('p', null, r.mode === 'draw' ? '🎨 Draw on your phone. Your drawing appears live on the big screen!' : '🙋 Stand where everyone can see you. Your secret prompt appears when you start.'),
              h('p', { class: 'muted' }, 'Tap ✅ when someone shouts the right answer, or ⏭ to skip to a new prompt.')),
            h('button', { class: 'btn go big block', onclick: () => send({ type: 'go' }) }, '▶ I’m ready. Start!'),
            h('p', { class: 'look' }, 'Starts automatically in ', NP.timer(r.deadline), 's'));
        } else if (r.isPerformer && r.stage === 'perform') {
          this.promptEl = h('div', { class: 'txt' });
          const buttons = h('div', { class: 'act-btns' },
            h('button', { class: 'btn go big', onclick: () => this.result('got') }, '✅ Got it!'),
            h('button', { class: 'btn big', onclick: () => this.result('skip') }, '⏭ Skip'));
          root.append(timerRow(r, `${mi.icon} ${mi.label}`));
          if (r.mode === 'draw') {
            root.append(h('div', { class: 'prompt-card small' }, h('div', { class: 'lbl' }, 'Draw this (no letters!)'), this.promptEl), this.drawPad(r.palette), buttons);
          } else {
            root.append(h('div', { class: 'prompt-card' }, h('div', { class: 'lbl' }, r.mode === 'hum' ? '🎵 Hum this tune' : '🎭 Act this out'), this.promptEl), buttons, h('p', { class: 'look' }, mi.rule));
          }
          root.append(this.progress);
        } else if (r.stage === 'perform') {
          root.append(timerRow(r, `${mi.icon} ${P.name}`));
          if (r.mode === 'draw') {
            const c = h('canvas', { class: 'board' });
            this.viewer = new NP.DrawBoard(c);
            viewerBoard = this.viewer;
            root.append(c);
          } else root.append(hero(mi.icon, `${P.name} is ${mi.verb}…`));
          root.append(h('p', { class: 'look', style: { fontSize: '1.4rem', fontWeight: 800, color: 'var(--gold-2)' } }, '📣 Shout out your guesses!'), this.progress);
        } else if (r.stage === 'ready') {
          root.append(hero(P.avatar, P.name, `is up next: ${mi.icon} ${mi.label}. Get ready to shout your guesses!`, `Performer ${r.turn} of ${r.of}`));
        } else {
          root.append(hero('👏', `${r.got} guessed!`, r.isPerformer ? 'Great performance! Take a bow.' : `Nice one, ${P.name}!${r.upNext ? ` Up next: ${r.upNext.avatar} ${r.upNext.name}` : ''}`));
        }
        this.update(s);
      },
      result(type) {
        const now = performance.now();
        if (this.lastTap && now - this.lastTap < 700) return;
        this.lastTap = now;
        NP.buzz(type === 'got' ? [20, 30, 20] : 30);
        if (this.pad) this.pad.clear();
        send({ type });
      },
      drawPad(palette) {
        const canvas = h('canvas', { class: 'board' });
        const pad = new NP.DrawBoard(canvas);
        this.pad = pad;
        let color = palette[0];
        let width = 8;
        let cur = null;
        let queue = [];
        const toBoard = (e) => {
          const b = canvas.getBoundingClientRect();
          return [
            Math.max(0, Math.min(NP.BOARD_W, Math.round(((e.clientX - b.left) / b.width) * NP.BOARD_W))),
            Math.max(0, Math.min(NP.BOARD_H, Math.round(((e.clientY - b.top) / b.height) * NP.BOARD_H))),
          ];
        };
        const flush = () => {
          if (!cur || !queue.length) return;
          const pts = queue;
          queue = [];
          send({ type: 'draw', sid: cur.sid, color: cur.color, w: cur.w, pts });
        };
        canvas.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          canvas.setPointerCapture(e.pointerId);
          const p = toBoard(e);
          cur = { sid: Math.random().toString(36).slice(2, 10), color, w: width, last: p };
          pad.add(cur.sid, color, width, p);
          queue.push(...p);
        });
        canvas.addEventListener('pointermove', (e) => {
          if (!cur) return;
          const p = toBoard(e);
          if (Math.hypot(p[0] - cur.last[0], p[1] - cur.last[1]) < 4) return;
          cur.last = p;
          pad.add(cur.sid, cur.color, cur.w, p);
          queue.push(...p);
        });
        const end = () => {
          flush();
          cur = null;
        };
        canvas.addEventListener('pointerup', end);
        canvas.addEventListener('pointercancel', end);
        this.flushTimer = setInterval(flush, 70);
        const swatches = palette.map((c, i) => h('button', {
          class: i === 0 ? 'sel' : '', style: { background: c },
          onclick: (e) => {
            color = c;
            [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('sel', b === e.currentTarget));
          },
        }));
        const sizeBtn = h('button', { class: 'btn', style: { padding: '0.5em 0.8em' }, onclick: () => { width = width === 8 ? 20 : 8; sizeBtn.textContent = width === 8 ? '✏️ Thin' : '🖌️ Thick'; } }, '✏️ Thin');
        return h('div', { style: { display: 'grid', gap: '0.5rem' } },
          canvas,
          h('div', { class: 'palette' }, h('div', { class: 'palette', style: { gap: '0.35rem' } }, swatches), h('span', { class: 'sp' }), sizeBtn,
            h('button', { class: 'btn', style: { padding: '0.5em 0.8em' }, onclick: () => { pad.clear(); send({ type: 'clear' }); } }, '🗑')));
      },
      update(s) {
        const r = s.round;
        if (this.promptEl && r.prompt && this.promptEl.textContent !== r.prompt) {
          this.promptEl.textContent = r.prompt;
          this.promptEl.classList.remove('pop');
          void this.promptEl.offsetWidth;
          this.promptEl.classList.add('pop');
        }
        this.progress.replaceChildren(h('span', null, `✅ ${r.got} guessed · ⏭ ${r.skipped} skipped`), h('span', { class: 'gold' }, `Team: ${r.total} / ${r.goal}`));
      },
      destroy() {
        clearInterval(this.flushTimer);
        if (this.pad) this.pad.destroy();
        if (this.viewer) {
          this.viewer.destroy();
          if (viewerBoard === this.viewer) viewerBoard = null;
        }
      },
    };
  }

  // ------------------------------------------------------------ reindeer lineup

  function lineupScreen() {
    return {
      mount(root, s) {
        const r = s.round;
        if (r.stage !== 'solving') {
          const solved = r.stage === 'solved';
          root.append(hero(solved ? '🎉' : '⏰', solved ? 'Harnessed! The sleigh can fly!' : 'Out of time!',
            solved ? `Solved in ${NP.plural(r.attempts.length, 'attempt')}. Amazing teamwork!` : 'Check the big screen for the right order.'));
          return;
        }
        this.sel = null;
        this.clues = h('div', { style: { display: 'grid', gap: '0.5rem' } });
        this.slots = h('div', { class: 'slots-v' }, Array.from({ length: 9 }, (_, i) => h('button', { class: 'dslot', onclick: () => this.tap(i) })));
        this.fb = h('div', { class: 'look' });
        this.submitBtn = h('button', { class: 'btn goldbtn big block', onclick: () => this.submit() }, '🛷 Harness them! (Submit)');
        root.append(
          timerRow(r),
          h('h2', null, '🔎 Your secret clue'),
          this.clues,
          h('p', { class: 'muted', style: { fontSize: '0.9rem' } }, 'Read your clue OUT LOUD! Position 1 is the FRONT. Tap one reindeer, then another, to swap them. Everyone sees the same line.'),
          this.slots, this.fb, this.submitBtn);
        this.update(s);
      },
      tap(i) {
        if (this.sel == null) {
          this.sel = i;
          NP.buzz(8);
        } else if (this.sel === i) {
          this.sel = null;
        } else {
          const a = this.sel;
          this.sel = null;
          [this.order[a], this.order[i]] = [this.order[i], this.order[a]];
          NP.buzz(15);
          send({ type: 'swap', a, b: i });
          this.paintOrder();
          return;
        }
        this.paintSel();
      },
      async submit() {
        const n = this.attempts + 1;
        if (!window.confirm(`Submit this lineup as attempt #${n}? Make sure the whole team agrees!`)) return;
        const res = await send({ type: 'submit' });
        if (!res.ok && res.error) NP.toast(res.error, 'bad');
        else if (res.ok && res.correct < 9) NP.toast(`${res.correct} of 9 in the right spot. Keep going!`, 'bad');
      },
      update(s) {
        const r = s.round;
        if (!this.slots) return;
        NP.setDeadline(r.deadline, r.duration);
        this.order = r.order.slice();
        this.reindeer = r.reindeer;
        this.attempts = r.attempts.length;
        this.paintOrder();
        const key = r.clues.join('|');
        if (key !== this.cluesKey) {
          this.cluesKey = key;
          this.clues.replaceChildren(...r.clues.map((c) => h('div', { class: 'clue' }, c)));
        }
        this.fb.textContent = r.lastCorrect != null
          ? `Last attempt: ${r.lastCorrect}/9 in the right spot · ${NP.plural(r.attempts.length, 'attempt')} so far`
          : 'No attempts yet. Fewer attempts = more spirit!';
        const wait = r.lockUntil - NP.now();
        this.submitBtn.disabled = wait > 0;
        clearTimeout(this.unlock);
        if (wait > 0) this.unlock = setTimeout(() => { this.submitBtn.disabled = false; }, wait + 50);
      },
      paintOrder() {
        [...this.slots.children].forEach((b, i) => {
          const d = this.reindeer[this.order[i]];
          b.style.borderLeft = `0.55rem solid ${d.color}`;
          b.replaceChildren(
            h('span', { class: 'n' }, String(i + 1)),
            h('span', { class: 'badge' }, d.badge),
            h('span', { class: 'nm' }, d.name),
            i === 0 ? h('span', { class: 'tag' }, 'FRONT') : i === 8 ? h('span', { class: 'tag' }, 'BY SLEIGH') : null);
        });
        this.paintSel();
      },
      paintSel() {
        [...this.slots.children].forEach((b, i) => b.classList.toggle('sel', i === this.sel));
      },
      destroy() { clearTimeout(this.unlock); },
    };
  }

  const ROUND_SCREENS = {
    trivia: { key: (r) => `${r.num}:${r.stage}`, screen: triviaScreen },
    emoji: { key: (r) => `${r.num}:${r.stage === 'puzzle' ? 'p' : 'd'}`, screen: emojiScreen },
    scramble: { key: (r) => `w${r.seq || 0}`, screen: scrambleScreen },
    panel: { key: (r) => r.stage, screen: panelScreen },
    wishes: { key: (r) => `${r.num || 0}:${r.stage}`, screen: wishesScreen },
    perform: { key: (r) => `${r.turn}:${r.stage}:${r.isPerformer ? 'me' : 'them'}`, screen: performScreen },
    lineup: { key: (r) => r.stage, screen: lineupScreen },
  };
})();
