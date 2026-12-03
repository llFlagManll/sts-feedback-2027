import { INTAKE_URL } from './config.js';

const sections = [
  {
    title: 'Как идёт работа',
    intro: 'Вспомни обычный рабочий день за последний месяц.',
    questions: [
      { key: 'mood', title: 'Как тебе в целом работалось в СТС за последний месяц?', choices: ['Очень тяжело', 'Скорее тяжело', 'По-разному', 'Скорее хорошо', 'Очень хорошо'], followup: ['moodNote', 'Что больше всего повлияло на ответ?'] },
      { key: 'strength', title: 'Вспомни недавний день, когда у тебя хорошо шла работа. Кто или что тогда помогло?' },
      { key: 'obstacles', title: 'На чём в твоей работе чаще всего теряется время?', choices: ['Неясная задача', 'Долго ждём решения', 'Не хватает людей', 'Не хватает материалов или инструмента', 'Теряется информация', 'Приходится переделывать', 'Другое', 'Ничего из перечисленного'], multiple: true, exclusive: 'Ничего из перечисленного', other: 'Другое', followup: ['obstacleNote', 'Как вы в такой ситуации справились?'] },
    ],
  },
  {
    title: 'Люди и справедливость',
    intro: 'Если вспоминается один конкретный случай, его достаточно.',
    questions: [
      { key: 'fairness', title: 'Был ли недавно случай, когда ты подумал «так нечестно»? Что случилось и как, по-твоему, стоило поступить?', hint: 'Например, ситуация с оплатой, графиком, нагрузкой, задачами или отношением к людям.' },
      { key: 'behavior', title: 'Если чьи-то действия или решения мешали тебе или команде работать, вспомни один случай. Что произошло и как это сказалось на работе или на людях?', hint: 'По желанию можно указать должность или имя человека.' },
      { key: 'speaking', title: 'Вспомни последний раз, когда тебе хотелось сказать о проблеме или предложить идею. Что получилось?', choices: ['Обсудили, и стало понятно, что делать дальше', 'Обсудили, итог мне неизвестен', 'Поднял вопрос и пока не получил ответа', 'Поговорил только с коллегами', 'Оставил при себе', 'Такого случая не было'], wide: true, followup: ['speakingNote', 'Что произошло дальше или что остановило тебя?'] },
    ],
  },
  {
    title: 'Что стоит изменить',
    intro: 'Расскажи, как лучше обсуждать идеи и с чего ты бы начал.',
    questions: [
      { key: 'channels', title: 'Как тебе удобнее рассказать о проблеме или предложить идею?', choices: ['Поговорить со своим руководителем', 'Написать ему лично', 'Обратиться напрямую к руководителю компании', 'Обсудить на встрече команды', 'Написать через форму без имени', 'Свой вариант'], multiple: true, other: 'Свой вариант' },
      { key: 'change', title: 'Если в 2027 году мы первым делом изменим одну вещь в твоей обычной работе, что это должно быть? По чему ты поймёшь, что оно помогло?', hint: 'Подойдёт и небольшое изменение, которое будет заметно в рабочем дне.' },
    ],
  },
];

const byId = (id) => document.getElementById(id);
const form = byId('feedback');
const submit = byId('submit');
const status = byId('form-status');
const intakeOpen = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(INTAKE_URL);
const answers = new Map();
let step = 0;
let visited = 0;
let submissionId;
let timer;

function element(tag, attributes = {}, content) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (content) node.textContent = content;
  return node;
}

function textInput(key, label, singleLine = false) {
  const node = element(singleLine ? 'input' : 'textarea', {
    id: key,
    class: singleLine ? 'text-input other' : 'text-input',
    maxlength: singleLine ? '180' : '2000',
    placeholder: singleLine ? 'Напиши свой вариант' : 'Можно ответить своими словами',
    'aria-labelledby': label,
  });
  node.value = answers.get(key) || '';
  node.addEventListener('input', () => {
    answers.set(key, node.value);
    submissionId = undefined;
    announce('');
  });
  return node;
}

function choicesFor(question, titleId) {
  const group = element('div', {
    class: 'choices', role: question.multiple ? 'group' : 'radiogroup', 'aria-labelledby': titleId,
  });
  if (question.wide) group.setAttribute('data-single-column', '');
  const other = question.other ? textInput(question.key + 'Other', titleId, true) : null;
  const clear = element('button', { type: 'button', class: 'clear' }, 'Снять выбор');

  const inputs = question.choices.map((choice) => {
    const label = element('label', { class: 'choice' });
    const input = element('input', { type: question.multiple ? 'checkbox' : 'radio', name: question.key, value: choice });
    label.append(input, element('span', {}, choice));
    group.append(label);
    return input;
  });

  function refresh() {
    const values = inputs.filter((item) => item.checked).map((item) => item.value);
    clear.hidden = values.length === 0;
    if (other) other.hidden = !values.includes(question.other);
    answers.set(question.key, question.multiple ? values : values[0] || '');
  }

  const saved = answers.get(question.key);
  for (const input of inputs) {
    input.checked = Array.isArray(saved) ? saved.includes(input.value) : input.value === saved;
    input.addEventListener('change', () => {
      if (question.multiple && input.checked) {
        for (const item of inputs) {
          if (item !== input && (input.value === question.exclusive || item.value === question.exclusive)) item.checked = false;
        }
        if (inputs.filter((item) => item.checked).length > 2) {
          input.checked = false;
          announce('В этом вопросе можно выбрать до двух вариантов.');
          return;
        }
      }
      submissionId = undefined;
      announce('');
      refresh();
    });
  }

  clear.addEventListener('click', () => {
    inputs.forEach((input) => { input.checked = false; });
    submissionId = undefined;
    refresh();
    inputs[0].focus();
    announce('');
  });
  refresh();
  return [group, ...(other ? [other] : []), clear];
}

function questionBlock(question, number) {
  const titleId = question.key + '-title';
  const wrapper = element('div', { class: 'question' });
  const title = element('div', { class: 'question-title', id: titleId });
  title.append(element('span', { class: 'question-number', 'aria-hidden': 'true' }, String(number)), element('span', {}, question.title));
  wrapper.append(title);
  if (question.hint || question.multiple) {
    wrapper.append(element('p', { class: 'hint' }, question.hint || 'Можно выбрать до двух вариантов.'));
  }

  if (question.choices) wrapper.append(...choicesFor(question, titleId));
  else wrapper.append(textInput(question.key, titleId));

  if (question.followup) {
    const [key, label] = question.followup;
    const block = element('div', { class: 'followup' });
    block.append(element('label', { id: key + '-label', class: 'hint', for: key }, label), textInput(key, key + '-label'));
    wrapper.append(block);
  }
  return wrapper;
}

function show(nextStep, focus = true) {
  step = nextStep;
  visited = Math.max(visited, step);
  const section = sections[step];
  byId('step-kicker').textContent = 'Раздел ' + (step + 1) + ' из ' + sections.length;
  byId('step-title').textContent = section.title;
  byId('step-intro').textContent = section.intro;
  const meter = form.querySelector('.meter');
  meter.setAttribute('aria-valuenow', String(step + 1));
  meter.firstElementChild.style.width = ((step + 1) / sections.length * 100) + '%';

  const fields = element('div', { class: 'section-fields' });
  const first = sections.slice(0, step).reduce((sum, item) => sum + item.questions.length, 1);
  section.questions.forEach((question, offset) => fields.append(questionBlock(question, first + offset)));
  byId('questions').replaceChildren(fields);

  byId('back').hidden = step === 0;
  byId('next').hidden = step === sections.length - 1;
  submit.hidden = step !== sections.length - 1;
  byId('sections').replaceChildren(...sections.map((entry, index) => {
    const button = element('button', { class: 'section-button', type: 'button' });
    button.append(element('span', { 'aria-hidden': 'true' }, String(index + 1).padStart(2, '0')), document.createTextNode(entry.title));
    if (step === index) button.setAttribute('aria-current', 'step');
    if (index > visited) button.disabled = true;
    button.addEventListener('click', () => show(index));
    return button;
  }));
  announce('');
  if (focus) byId('step-title').focus();
}

function announce(message, waiting = false) {
  status.textContent = message;
  status.dataset.tone = waiting ? 'wait' : 'error';
}

function payload() {
  const result = {};
  for (const section of sections) {
    for (const question of section.questions) {
      const value = answers.get(question.key);
      result[question.key] = question.multiple ? (value || []) : (value || '').trim();
      if (question.followup) {
        const [note] = question.followup;
        result[note] = (answers.get(note) || '').trim();
      }
      if (question.other) {
        const key = question.key + 'Other';
        result[key] = result[question.key].includes(question.other) ? (answers.get(key) || '').trim() : '';
      }
    }
  }
  return result;
}

function setWorking(working) {
  form.querySelectorAll('#questions input, #questions textarea, #questions button, #back, #submit')
    .forEach((control) => { control.disabled = working; });
  byId('sections').querySelectorAll('button')
    .forEach((button, index) => { button.disabled = working || index > visited; });
  if (working) form.setAttribute('aria-busy', 'true');
  else form.removeAttribute('aria-busy');
}

function unlock(message) {
  clearTimeout(timer);
  timer = undefined;
  setWorking(false);
  announce(message);
}

byId('back').addEventListener('click', () => show(step - 1));
byId('next').addEventListener('click', () => show(step + 1));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (step !== sections.length - 1 || timer) return;
  if (!intakeOpen) {
    announce('Приём ответов ещё не открыт.');
    return;
  }
  const data = payload();
  if (!Object.values(data).some((value) => value.length)) {
    announce('Ответь хотя бы на один вопрос, чтобы отправить анкету.');
    return;
  }
  submissionId ||= crypto.randomUUID();
  const post = element('form', { action: INTAKE_URL, target: 'receipt', method: 'post', hidden: '' });
  const payloadField = element('input', { type: 'hidden', name: 'payload' });
  payloadField.value = JSON.stringify({ id: submissionId, answers: data, website: byId('website').value });
  post.append(payloadField);
  document.body.append(post);
  setWorking(true);
  announce('Отправляем ответы…', true);
  timer = setTimeout(() => unlock('Подтверждение пока не пришло. Ответы остались в форме. Можно нажать «Отправить» ещё раз.'), 25000);
  post.submit();
  post.remove();
});

window.addEventListener('message', (event) => {
  if (!/^https:\/\/(?:[a-z0-9-]+[.])*googleusercontent[.]com$/i.test(event.origin)) return;
  const receipt = event.data;
  if (!submissionId || receipt?.type !== 'sts-feedback-receipt' || receipt.id !== submissionId || form.hidden) return;
  if (receipt.ok !== true) {
    unlock('Ответы остались в форме. Попробуй отправить их ещё раз.');
    return;
  }
  clearTimeout(timer);
  form.reset();
  answers.clear();
  form.hidden = true;
  byId('sections').replaceChildren();
  byId('thanks').hidden = false;
  byId('thanks').querySelector('h2').focus();
});

const trap = element('div', { class: 'trap', 'aria-hidden': 'true' });
trap.append(element('label', { for: 'website' }, 'Сайт'), element('input', { id: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' }));
form.append(trap);
byId('availability').hidden = intakeOpen;
form.hidden = false;
show(0, false);
